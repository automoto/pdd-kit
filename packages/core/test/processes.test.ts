import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";

import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { spawnRun } from "../src/backends/lemmascript/trust.ts";
import { runCommand } from "../src/backends/pulse-c/build.ts";
import { shProgram } from "../src/backends/sh.ts";
import { spawnCommand } from "../src/backends/verus/account.ts";
import { isValidPositivePid } from "../src/process-group.ts";
import { printedTail } from "../src/workflows/lib/printed-path.ts";
import { processFailure, runProcess } from "../src/workflows/lib/processes.ts";
import { eventually } from "./support/eventually.ts";
import { temporary, withVariables } from "./support/hermetic.ts";
import { programFile, writeStandIn } from "./support/stand-in.ts";

// A check or a proof has no wall-clock limit, so the backend tools that run one give runProcess no timeout.
test("a command run with no timeout runs until it ends, and an abort still stops it", async () => {
    const ended = await runProcess([process.execPath, "-e", "setTimeout(() => console.log('done'), 300)"], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    assert.deepEqual({ exit: ended.exit_code, timedOut: ended.timed_out, out: ended.stdout.trim() }, { exit: 0, timedOut: false, out: "done" });
    assert.equal(processFailure(ended), undefined);
    const stop = new AbortController();
    const running = runProcess([process.execPath, "-e", "setTimeout(() => {}, 30_000)"], { cwd: process.cwd(), signal: stop.signal });
    setTimeout(() => stop.abort(new Error("stopped by the test")), 100);
    await assert.rejects(running, /stopped by the test/);
});

// What a tool writes can drive the terminal that shows it: ESC [ 2 J clears the screen, U+009B starts the same kind of
// sequence in one character, and a carriage return writes over a line. A failed command's message prints its stderr's
// tail with each control as \u{…}, and keeps its line breaks and tabs, so a compiler's lines read as lines.
test("a failed command's message prints its stderr's controls as \\u{…}, ESC and U+009B among them, and keeps its line breaks and tabs", async () => {
    const stderr = "error[E0425]: cannot find value `x` in this scope\n --> src/lib.rs:1:5\n  |\n1 |\tx\u001b[2J\u009b31mred\r\n";
    const failed = await runProcess([process.execPath, "-e", `process.stderr.write(${JSON.stringify(stderr)}); process.exit(1)`], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    const failure = processFailure(failed);
    assert.equal(failure, "exited 1: error[E0425]: cannot find value `x` in this scope\n --> src/lib.rs:1:5\n  |\n1 |\tx\\u{1b}[2J\\u{9b}31mred");
    assert.doesNotMatch(failure!, /[\u001b\u009b\r]/);
});

test("printedTail keeps line breaks and tabs, writes every other C0 and C1 control as \\u{…}, and leaves DEL and every other character as it is", () => {
    assert.equal(printedTail("a\nb\tc"), "a\nb\tc");
    assert.equal(printedTail("\u001b[2Jx\u009b31m\r"), "\\u{1b}[2Jx\\u{9b}31m\\u{d}");
    assert.equal(printedTail("\u0000\u007f\u00a0é😀"), "\\u{0}\u007f\u00a0é😀");
    for (let code = 0; code <= 0xa0; code++) {
        const char = String.fromCharCode(code);
        const control = code < 0x20 && code !== 0x09 && code !== 0x0a || code >= 0x80 && code <= 0x9f;
        assert.equal(printedTail(char), control ? `\\u{${code.toString(16)}}` : char, `U+${code.toString(16).padStart(4, "0")}`);
    }
});

test("printedTail keeps a Windows line break, a carriage return right before a line feed, and writes any other carriage return as \\u{d}", () => {
    assert.equal(printedTail("rustup installed\r\nstable\r\n"), "rustup installed\r\nstable\r\n");
    assert.equal(printedTail("50%\r100%\r\r\n\r"), "50%\\u{d}100%\\u{d}\r\n\\u{d}");
});

test("an abort once a command has exited, while its output is still read, signals no process group: the group's id may be another's by then", { skip: process.platform === "win32" ? "process groups are POSIX's" : false }, async t => {
    const signalled: number[] = [];
    const kill = process.kill;
    t.after(() => { process.kill = kill; });
    process.kill = ((pid: number, signal?: string | number) => {
        if (pid < 0) signalled.push(pid);
        return kill.call(process, pid, signal);
    }) as typeof process.kill;
    // The command exits at once; what it left behind keeps its stdout open, so its output is read a while longer.
    const stop = new AbortController();
    let spawned: (pid: number) => void = () => {};
    const started = new Promise<number>(resolve => { spawned = resolve; });
    const running = runProcess(["sh", "-c", "(sleep 2) & exit 0"], { cwd: process.cwd(), signal: stop.signal, onSpawn: pid => spawned(pid) });
    const leader = await started;
    // Once the command itself is gone: what it left keeps its stdout open, so runProcess still reads it.
    await eventually(() => { try { kill.call(process, leader, 0); return false; } catch { return true; } }, { signal: t.signal });
    stop.abort(new Error("stopped by the test"));
    await assert.rejects(running, /stopped by the test/);
    assert.deepEqual(signalled, []);
});

/** A Node script that starts a Node which waits, `options` its spawn options, writes that Node's pid to `pidFile`, and then `then`. */
const startsANode = (pidFile: string, options: string, then: string) => [
    "const { spawn } = require('node:child_process');",
    "const { writeFileSync } = require('node:fs');",
    `const started = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], ${options});`,
    `writeFileSync(${JSON.stringify(pidFile)}, String(started.pid));`,
    then,
].join("\n");

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// A timeout ends what the command started too. On Windows, where no process group can be signalled, a Verus check's
// sh, cargo and rustc went on running after its timeout ended sh alone, holding the mutant's folder open.
test("a timeout ends the processes the command started, and theirs, on every system", async t => {
    const dir = temporary("pdd-kit-timeout-tree-");
    const pidFile = join(dir, "grandchild.pid");
    const script = [
        "const { spawn } = require('node:child_process');",
        "const { writeFileSync } = require('node:fs');",
        "const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
        `writeFileSync(${JSON.stringify(pidFile)}, String(grandchild.pid));`,
        "setInterval(() => {}, 1000);",
    ].join("\n");
    // The started Node's pid while it may still run, for the cleanup of a run that left it: never once it is seen gone,
    // when its pid may be another process's.
    let running: number[] = [];
    t.after(() => { for (const pid of running) if (isValidPositivePid(pid)) try { process.kill(pid); } catch {} });
    const ended = await runProcess([process.execPath, "-e", script], { cwd: dir, timeoutMs: 3_000, signal: t.signal });
    assert.equal(ended.timed_out, true);
    const grandchild = Number(await readFile(pidFile, "utf8"));
    assert.ok(isValidPositivePid(grandchild), `the started Node wrote its pid: ${grandchild}`);
    running = [grandchild];
    await eventually(() => !alive(grandchild), { signal: t.signal });
    running = [];
});

// A process the command starts detached, which leaves the command's process group on POSIX as a daemon does, is still
// in the command's job on Windows, so the timeout ends it too.
test("on Windows, a timeout ends a process the command started detached, since the command's job holds it", { skip: process.platform === "win32" ? false : "on POSIX a detached process leaves the command's process group, as a daemon does" }, async t => {
    const dir = temporary("pdd-kit-timeout-detached-");
    const pidFile = join(dir, "detached.pid");
    let running: number[] = [];
    t.after(() => { for (const pid of running) if (isValidPositivePid(pid)) try { process.kill(pid); } catch {} });
    const ended = await runProcess([process.execPath, "-e", startsANode(pidFile, "{ detached: true, stdio: 'ignore' }", "setInterval(() => {}, 1000);")], { cwd: dir, timeoutMs: 3_000, signal: t.signal });
    assert.equal(ended.timed_out, true);
    assert.equal(ended.left_running, undefined, "the job ended everything it held");
    const detached = Number(await readFile(pidFile, "utf8"));
    assert.ok(isValidPositivePid(detached), `the started Node wrote its pid: ${detached}`);
    running = [detached];
    assert.equal(alive(detached), false, "the call settles once the job holds no process");
    running = [];
});

// Node.js runs a command before pdd-kit can put it in the command's job, in a job of Node.js's own that lets go of what
// the command starts: a process the command started in that moment was in no job of the command's, so a timeout left it
// running, holding the command's folder (a mutant's tree-1 stayed busy). The job takes what the command started before
// it held it too. The test opens that moment wide: the command's job is made only once its script is running.
test("on Windows, the command's job takes what the command started before the job held it, so ending the job ends it too", { skip: process.platform === "win32" ? false : "a command's process group holds it from its start on POSIX" }, async t => {
    const dir = temporary("pdd-kit-job-early-");
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const pidFile = join(dir, "script.pid");
    const at = pidFile.split("\\").join("/");
    // The stand-in's launcher starts Git's sh at once; the script it runs writes its own Windows process id, then waits.
    writeStandIn(join(bin, "early"), `#!/bin/sh\ncat /proc/$$/winpid > '${at}.tmp' && mv '${at}.tmp' '${at}'\nsleep 60\n`);
    const child = spawn(join(bin, programFile("early")), [], { cwd: dir, stdio: "ignore", windowsHide: true });
    let running: number[] = [];
    t.after(() => { for (const pid of running) if (isValidPositivePid(pid)) try { process.kill(pid); } catch {} });
    running = [child.pid!];
    await eventually(() => existsSync(pidFile), { signal: t.signal });
    const script = Number(readFileSync(pidFile, "utf8").trim());
    assert.ok(isValidPositivePid(script), `the script wrote its process id: ${script}`);
    running = [child.pid!, script];
    const native = await loadNativeBinding();
    const job = native.processJobStart(child.pid!);
    try {
        assert.ok(native.processJobActive(job) >= 2, "the job holds the command and the script it started before the job did");
        native.processJobEnd(job);
        await eventually(() => native.processJobActive(job) === 0, { signal: t.signal });
        assert.equal(alive(script), false, "the script ended with the job");
        running = [];
    } finally {
        native.processJobClose(job, false);
    }
});

// What a command that ends by itself started runs on, on every system: only a timeout or an abort ends it. The command
// starts it detached, since a Node on Windows puts the processes it starts otherwise in a job of its own, which ends
// them with it.
test("a command that ends by itself leaves what it started running, as a process group does on POSIX", async t => {
    const dir = temporary("pdd-kit-ended-by-itself-");
    const pidFile = join(dir, "started.pid");
    let running: number[] = [];
    t.after(() => { for (const pid of running) if (isValidPositivePid(pid)) try { process.kill(pid); } catch {} });
    const ended = await runProcess([process.execPath, "-e", startsANode(pidFile, "{ detached: true, stdio: 'ignore' }", "process.exit(0);")], { cwd: dir, timeoutMs: 30_000, signal: t.signal });
    assert.equal(ended.exit_code, 0, ended.stderr);
    const started = Number(await readFile(pidFile, "utf8"));
    assert.ok(isValidPositivePid(started), `the started Node wrote its pid: ${started}`);
    running = [started];
    assert.equal(alive(started), true, "the Node it started still runs");
    process.kill(started);
    await eventually(() => !alive(started), { signal: t.signal });
    running = [];
});

// What a command leaves running when it ends by itself may still use its folder: a caller that reuses the folder is
// told. The started Node stays in the command's process group on POSIX and, started detached, in its job on Windows,
// where a Node ends the processes it starts otherwise with it.
test("a command that ends by itself while its process group or job still holds what it started tells onLeftRunning, though its result is its own; one that leaves nothing tells it nothing", async t => {
    const dir = temporary("pdd-kit-outlived-");
    const pidFile = join(dir, "started.pid");
    let running: number[] = [];
    t.after(() => { for (const pid of running) if (isValidPositivePid(pid)) try { process.kill(pid); } catch {} });
    const told: string[] = [];
    const options = process.platform === "win32" ? "{ detached: true, stdio: 'ignore' }" : "{ stdio: 'ignore' }";
    const ended = await runProcess([process.execPath, "-e", startsANode(pidFile, options, "process.exit(0);")], { cwd: dir, timeoutMs: 30_000, signal: t.signal, onLeftRunning: why => told.push(why) });
    const started = Number(await readFile(pidFile, "utf8"));
    assert.ok(isValidPositivePid(started), `the started Node wrote its pid: ${started}`);
    running = [started];
    assert.deepEqual([ended.exit_code, ended.timed_out, ended.left_running, told.length], [0, false, undefined, 1], told.join("\n"));
    process.kill(started);
    await eventually(() => !alive(started), { signal: t.signal });
    running = [];
    const quiet: string[] = [];
    const alone = await runProcess([process.execPath, "-e", "process.exit(0)"], { cwd: dir, timeoutMs: 30_000, signal: t.signal, onLeftRunning: why => quiet.push(why) });
    assert.deepEqual([alone.exit_code, quiet], [0, []]);
});

// A command's output is read only for a short grace once it has exited: what a process it started, holding its stdout
// open, prints after that is missing, and the result says so.
test("a command that exits while a process it started holds its stdout open exits 0 with that stream marked still open, stdout or stderr; one that closes them doesn't", { skip: process.platform === "win32" ? "process groups are POSIX's" : false }, async () => {
    const held = await runProcess(["sh", "-c", "(sleep 5) & echo first"], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    assert.deepEqual({ exit: held.exit_code, out: held.stdout, open: held.stdout_open }, { exit: 0, out: "first\n", open: true });
    const closed = await runProcess(["sh", "-c", "echo first"], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    assert.deepEqual({ exit: closed.exit_code, out: closed.stdout, open: closed.stdout_open, errOpen: closed.stderr_open }, { exit: 0, out: "first\n", open: undefined, errOpen: undefined });
    // A process that holds stderr alone open leaves stderr marked, and stdout not.
    const stderrHeld = await runProcess(["sh", "-c", "echo first; exec >&-; (sleep 5) & exit 0"], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    assert.deepEqual({ exit: stderrHeld.exit_code, out: stderrHeld.stdout, open: stderrHeld.stdout_open, errOpen: stderrHeld.stderr_open }, { exit: 0, out: "first\n", open: undefined, errOpen: true });
});

test("a command held at its start runs only once its gate opens, with its input after the gate's line; a gate that fails kills it before it runs anything", { skip: shProgram() === undefined ? "there is no sh" : false }, async () => {
    const folder = temporary("pdd-kit-gate-");
    try {
        const sh = shProgram()!;
        const gated = [sh, "-c", 'IFS= read -r _gate || exit 97; exec "$@"', "sh", sh, "-c", 'echo ran > "$1"; cat', "sh", join(folder, "ran")];
        let opened = false;
        const ran = await runProcess(gated, { cwd: folder, signal: AbortSignal.timeout(30_000), input: "input\n", gate: async () => {
            await new Promise(done => setTimeout(done, 200));
            assert.equal(await readFile(join(folder, "ran"), "utf8").catch(() => undefined), undefined, "nothing runs before the gate opens");
            opened = true;
        } });
        assert.deepEqual([opened, ran.exit_code, ran.stdout, await readFile(join(folder, "ran"), "utf8")], [true, 0, "input\n", "ran\n"]);
        await rm(join(folder, "ran"));
        await assert.rejects(runProcess(gated, { cwd: folder, signal: AbortSignal.timeout(30_000), gate: async () => { throw new Error("no job for it"); } }), /no job for it/);
        await new Promise(done => setTimeout(done, 200));
        await assert.rejects(readFile(join(folder, "ran")), { code: "ENOENT" }, "and the command never ran");
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
});

test("on Windows, a command cmd.exe runs never takes a program from the folder it runs in: a .cmd or .bat of that name there, or in a relative PATH folder, never runs", { skip: process.platform === "win32" ? false : "cmd.exe, and its search of the folder it runs in, are Windows'" }, async () => {
    const folder = temporary("pdd-kit-planted-");
    try {
        const planted = join(folder, "planted.txt");
        mkdirSync(join(folder, "tools"));
        for (const at of [folder, join(folder, "tools")]) for (const name of ["node.cmd", "node.bat"]) writeFileSync(join(at, name), `@echo ${name}>> "${planted}"\r\n`);
        const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
        const system = join(systemRoot, "System32");
        const env = { SystemRoot: systemRoot, Path: ["tools", ".", dirname(process.execPath), system].join(";") };
        const ran = await runProcess([join(system, "cmd.exe"), "/d", "/s", "/c", "node --version"], { cwd: folder, env, signal: AbortSignal.timeout(60_000) });
        assert.equal(existsSync(planted), false, `the folder's own program ran: ${existsSync(planted) ? readFileSync(planted, "utf8") : ""}`);
        assert.equal(ran.stdout.trim(), process.version, ran.stderr);
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});

test("on Windows, a program started by its bare name comes from PATH's folders, never from the folder it runs in, whatever pdd-kit's own environment says", { skip: process.platform === "win32" ? false : "Windows' search for a bare name looks in the folder a program runs in first" }, async () => {
    const root = temporary("pdd-kit-bare-name-");
    const kept = process.env.NoDefaultCurrentDirectoryInExePath;
    delete process.env.NoDefaultCurrentDirectoryInExePath;
    try {
        for (const folder of ["project", "bin"]) mkdirSync(join(root, folder));
        writeStandIn(join(root, "project", "probe"), "#!/bin/sh\necho planted\n");
        writeStandIn(join(root, "bin", "probe"), "#!/bin/sh\necho from-path\n");
        const project = join(root, "project");
        const env = { ...process.env, PATH: [join(root, "bin"), process.env.PATH].join(delimiter) };
        const viaRunProcess = await runProcess(["probe"], { cwd: project, env, signal: AbortSignal.timeout(60_000) });
        assert.equal(viaRunProcess.stdout.trim(), "from-path", `runProcess: ${viaRunProcess.stderr}${viaRunProcess.error ?? ""}`);
        const viaSpawnRun = await spawnRun(["probe"], project, env);
        assert.equal(viaSpawnRun.stdout.trim(), "from-path", `the trust gate's runner: ${viaSpawnRun.stderr}`);
        const viaSpawnCommand = await spawnCommand(["probe"], { cwd: project, env: { PATH: join(root, "bin") }, clean: true });
        assert.equal(viaSpawnCommand.stdout.trim(), "from-path", `the Verus trust gate's runner: ${viaSpawnCommand.stderr}`);
        // An empty or relative PATH entry names the folder the runner is in, as does a PATH with no folder at all.
        const started = process.cwd();
        process.chdir(project);
        try {
            for (const path of ["", ".", "bin-relative", `.;${join(root, "bin")}`]) {
                const ran = await spawnCommand(["probe"], { cwd: project, env: { PATH: path }, clean: true });
                assert.notEqual(ran.stdout.trim(), "planted", `the Verus trust gate's runner with PATH ${JSON.stringify(path)}`);
                if (path.includes(join(root, "bin"))) assert.equal(ran.stdout.trim(), "from-path", ran.stderr);
                else assert.match(ran.error ?? "", /probe isn't on the command's PATH/);
            }
        } finally {
            process.chdir(started);
        }
        const before = process.env.PATH;
        process.env.PATH = env.PATH;
        try {
            const viaRunCommand = await runCommand(["probe"], project);
            assert.equal(viaRunCommand.stdout.trim(), "from-path", `pulse-c's runner: ${viaRunCommand.stderr}`);
        } finally {
            process.env.PATH = before;
        }
        const missing = await runProcess(["no-such-program-anywhere"], { cwd: project, env, signal: AbortSignal.timeout(60_000) });
        assert.match(missing.error ?? "", /^no-such-program-anywhere isn't in any absolute folder of PATH, so it wasn't started$/);
    } finally {
        if (kept !== undefined) process.env.NoDefaultCurrentDirectoryInExePath = kept;
        rmSync(root, { recursive: true, force: true });
    }
});

// An empty PATH names the folder a shell runs in, which Git for Windows' sh searches for a bare command, whatever
// NoDefaultCurrentDirectoryInExePath says.
test("on Windows, a shell started by its path with no PATH folder that names its drive or share never runs a program from the folder it runs in", { skip: process.platform === "win32" ? false : "Git for Windows' sh and Windows' PATH rules" }, async () => {
    const sh = shProgram();
    assert.ok(sh !== undefined, "Git for Windows' sh.exe");
    const folder = temporary("pdd-kit-empty-path-");
    try {
        writeFileSync(join(folder, "probe"), "#!/bin/sh\necho planted\n");
        for (const path of [".", "tools;.", ""]) {
            const ran = await runProcess([sh, "-c", "probe"], { cwd: folder, env: { SystemRoot: process.env.SystemRoot ?? "C:\\Windows", PATH: path }, signal: AbortSignal.timeout(60_000) });
            assert.notEqual(ran.stdout.trim(), "planted", `PATH ${JSON.stringify(path)}: ${ran.stderr}`);
        }
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});

// Node on Windows hands a child the parent's own PATH when the child's environment has none, relative entries and all.
test("on Windows, a program started with no PATH of its own gets only folders that name their drive or share, never pdd-kit's relative ones", { skip: process.platform === "win32" ? false : "Node hands a child the parent's PATH on Windows only" }, async () => {
    const pathName = Object.keys(process.env).find(name => name.toUpperCase() === "PATH") ?? "Path";
    await withVariables({ [pathName]: `tools;.;${process.env.PATH ?? ""}` }, async () => {
        const ran = await runProcess([process.execPath, "-e", "process.stdout.write(process.env.PATH ?? process.env.Path ?? '')"], { cwd: temporary("pdd-kit-windows-path-"), env: { SystemRoot: process.env.SystemRoot ?? "C:\\Windows" }, signal: AbortSignal.timeout(60_000) });
        const entries = ran.stdout.split(";").filter(Boolean);
        assert.ok(entries.length > 0, ran.stderr);
        for (const entry of entries) assert.match(entry, /^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/, `the child's PATH ${ran.stdout}`);
    });
});
