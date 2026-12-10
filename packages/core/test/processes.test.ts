import "./support/setup.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";

import { spawnRun } from "../src/backends/lemmascript/trust.ts";
import { runCommand } from "../src/backends/pulse-c/build.ts";
import { shProgram } from "../src/backends/sh.ts";
import { spawnCommand } from "../src/backends/verus/account.ts";
import { processFailure, runProcess } from "../src/workflows/lib/processes.ts";
import { eventually } from "./support/eventually.ts";
import { temporary } from "./support/hermetic.ts";
import { writeStandIn } from "./support/stand-in.ts";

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
    const folder = mkdtempSync(join(tmpdir(), "pdd-kit-planted-"));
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
    const root = mkdtempSync(join(tmpdir(), "pdd-kit-bare-name-"));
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
        assert.match(missing.error ?? "", /isn't in any folder PATH names by its drive or share/);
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
    const folder = mkdtempSync(join(tmpdir(), "pdd-kit-empty-path-"));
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
    const kept = process.env[pathName];
    process.env[pathName] = `tools;.;${kept ?? ""}`;
    try {
        const ran = await runProcess([process.execPath, "-e", "process.stdout.write(process.env.PATH ?? process.env.Path ?? '')"], { cwd: tmpdir(), env: { SystemRoot: process.env.SystemRoot ?? "C:\\Windows" }, signal: AbortSignal.timeout(60_000) });
        const entries = ran.stdout.split(";").filter(Boolean);
        assert.ok(entries.length > 0, ran.stderr);
        for (const entry of entries) assert.match(entry, /^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/, `the child's PATH ${ran.stdout}`);
    } finally {
        process.env[pathName] = kept;
    }
});
