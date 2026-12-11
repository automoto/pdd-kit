import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { chmod, copyFile, link, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { basename, delimiter, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { platformOf, ToolInstallStop } from "../src/backends/install.ts";
import { palTool } from "../src/backends/pulse-c/index.ts";
import { registry } from "../src/backends/registry.ts";
import { verusBundleName, verusInstallLines } from "../src/backends/verus/account.ts";
import { verus, verusRelease } from "../src/backends/verus/index.ts";
import { repositoryRoot } from "../src/plans/plan-tests.ts";
import { temporary } from "./support/hermetic.ts";
import { fakeLscPackage } from "./support/lemmascript-project.ts";
import { zip } from "./support/zip.ts";

const posixOnly = { skip: process.platform === "win32" && "plants POSIX shell scripts" };

/** A project folder holding a program for each of `names`, each of which leaves a file named `ran-<name>` when it runs. */
async function plantedFolder(t: TestContext, names: readonly string[]) {
  const folder = await realpath(temporary("pdd-kit-planted-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  for (const name of names) {
    const program = join(folder, name);
    await writeFile(program, `#!/bin/sh\n: > "$(dirname "$0")/ran-${name}"\necho planted\n`);
    await chmod(program, 0o755);
  }
  return { folder, ran: (name: string) => existsSync(join(folder, `ran-${name}`)) };
}

/** Puts `entry` first on this process's PATH for the test: what a command started by name with no env of its own searches. */
function firstOnPath(t: TestContext, entry: string) {
  const before = process.env.PATH;
  process.env.PATH = `${entry}:${before ?? ""}`;
  t.after(() => { process.env.PATH = before; });
}

test("a plan's repository is read with the git PATH's absolute folders hold, never one a relative PATH entry finds", posixOnly, async t => {
  const { folder, ran } = await plantedFolder(t, ["git"]);
  firstOnPath(t, relative(process.cwd(), folder));
  assert.notEqual(await repositoryRoot(folder), "planted");
  assert.equal(ran("git"), false, "the planted git ran");
});

/** The programs pdd-kit, its backends and the trust gate start, by the names a planted copy would take. */
const startedNames = ["apalache-mc", "bash", "bun", "cargo", "cc", "clang", "cmd", "curl", "docker", "dotnet", "elan", "gcc", "gh", "git", "java", "lake", "lean", "lsc", "make", "node", "npm", "npx", "pal", "palcs", "python3", "rustc", "rustup", "sh", "ssh", "tar", "unzip", "uv", "verus", "z3"];

/**
 * Programs of each of `names` in two folders, which write down that they ran, whatever PATH they run with, and fail:
 * `planted`, a project's folder, where each leaves `ran-<name>`, and `standIns`, an absolute folder, where each adds
 * its name to `started`. Elsewhere each is an sh script; on Windows a .cmd file, and an .exe, this Node by a hard link
 * (a copy where none can be made), which writes through the module NODE_OPTIONS loads in every Node: a program in
 * neither folder, such as pdd-kit's own Node, writes nothing.
 */
async function programsEverywhere(t: TestContext, names: readonly string[]) {
  const made = async (prefix: string) => {
    const folder = await realpath(temporary(prefix));
    t.after(() => rm(folder, { recursive: true, force: true }));
    return folder;
  };
  const planted = await made("pdd-kit-planted-");
  const standIns = await made("pdd-kit-stand-ins-");
  const marker = join(await made("pdd-kit-marker-"), "marker.mjs");
  const ran = (name: string) => existsSync(join(planted, `ran-${name}`));
  const started = () => new Set(existsSync(join(standIns, "started")) ? readFileSync(join(standIns, "started"), "utf8").split(/\r?\n/).map(line => line.trim()).filter(Boolean) : []);
  if (process.platform !== "win32") {
    for (const name of names) {
      await writeFile(join(planted, name), `#!/bin/sh\n: > "${planted}/ran-${name}"\nexit 1\n`);
      await writeFile(join(standIns, name), `#!/bin/sh\necho ${name} >> "${standIns}/started"\nexit 1\n`);
      await chmod(join(planted, name), 0o755);
      await chmod(join(standIns, name), 0o755);
    }
    return { planted, standIns, ran, started, env: {} };
  }
  await writeFile(marker, [
    'import { appendFileSync, writeFileSync } from "node:fs";',
    'import { basename, dirname } from "node:path";',
    "const folder = dirname(process.execPath).toLowerCase();",
    "const name = basename(process.execPath, \".exe\");",
    `if (folder === ${JSON.stringify(planted.toLowerCase())}) { writeFileSync(${JSON.stringify(join(planted, "ran-"))} + name, ""); process.exit(1); }`,
    `if (folder === ${JSON.stringify(standIns.toLowerCase())}) { appendFileSync(${JSON.stringify(join(standIns, "started"))}, name + "\\n"); process.exit(1); }`,
    "",
  ].join("\n"));
  for (const name of names) {
    for (const folder of [planted, standIns]) await link(process.execPath, join(folder, `${name}.exe`)).catch(() => copyFile(process.execPath, join(folder, `${name}.exe`)));
    await writeFile(join(planted, `${name}.cmd`), `@echo off\r\ntype nul > "${planted}\\ran-${name}"\r\nexit /b 1\r\n`);
    await writeFile(join(standIns, `${name}.cmd`), `@echo off\r\necho ${name}>> "${standIns}\\started"\r\nexit /b 1\r\n`);
  }
  return { planted, standIns, ran, started, env: { NODE_OPTIONS: `--import=${pathToFileURL(marker).href}` } };
}

/** Whether PAL installs on this machine: its install stops, before anything runs, on a platform pulse-c doesn't install on. */
function palInstalls(): boolean {
  try {
    palTool.install("pal");
    return true;
  } catch (error) {
    if (error instanceof ToolInstallStop) return false;
    throw error;
  }
}

test("no pdd-kit command, run in a project that holds a program of every name pdd-kit starts with the project on PATH every way, runs one of them, though each looks a program up", { timeout: 900_000 }, async t => {
  const { planted, standIns, ran, started, env: marking } = await programsEverywhere(t, startedNames);
  const home = await realpath(temporary("pdd-kit-planted-home-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  // The pinned lsc in the run's tools folder, as pdd-kit installs it: its stand-in adds lsc to the stand-ins' list, so a
  // command that reaches lsc shows it reached that package, never an lsc the project holds.
  await fakeLscPackage(join(home, "tools"), `require("node:fs").appendFileSync(${JSON.stringify(join(standIns, "started"))}, "lsc\\n"); process.exit(1);`);
  await writeFile(join(planted, "a.ts"), "export function f(x: number): number {\n  //@ ensures \\result === x\n  return x;\n}\n");
  await writeFile(join(planted, "a.c"), "int f(int x) { return x; }\n");
  await writeFile(join(planted, "Cargo.toml"), '[package]\nname = "a"\nversion = "0.1.0"\nedition = "2021"\n');
  await mkdir(join(planted, "src"));
  await writeFile(join(planted, "src", "lib.rs"), "pub fn f(x: u32) -> u32 { x }\n");
  await writeFile(join(planted, "Spec.tla"), "---- MODULE Spec ----\nVARIABLE x\nInit == x = 0\nNext == x' = x\n====\n");
  await writeFile(join(planted, "Spec.cfg"), "INIT Init\nNEXT Next\n");
  await mkdir(join(planted, ".github", "pdd-kit"), { recursive: true });
  const repository = fileURLToPath(new URL("../../..", import.meta.url));
  await copyFile(join(repository, ".github", "pdd-kit", "trust-gate.mjs"), join(planted, ".github", "pdd-kit", "trust-gate.mjs"));
  // PATH is the project, three ways, then the stand-ins alone. A dead proxy and npm offline: a tool pdd-kit installs on
  // first use fails at once, and nothing waits on a download.
  const dead = "http://127.0.0.1:9";
  const temp = temporary("pdd-kit-planted-temp-");
  const windows = process.platform === "win32" ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, TEMP: temp, TMP: temp, USERPROFILE: home } : {};
  const env = {
    ...windows, ...marking, HOME: home, PDD_KIT_TOOLS_HOME: join(home, "tools"), HTTPS_PROXY: dead, HTTP_PROXY: dead, npm_config_offline: "true",
    PATH: ["", ".", join("..", basename(planted)), standIns].join(delimiter),
  };
  const pddKit = join(repository, "packages", "core", "bin", "pdd-kit.mjs");
  // Each run, and what shows it reached a lookup on Linux and macOS: the stand-ins it started, the pinned lsc among them,
  // or the refusal of one it found nowhere. On Windows, where the backends' steps differ, a stand-in or a refusal,
  // whichever it was: the launch's, or the install's for a command its job gate finds no program file for, such as PAL's
  // sh where no Git for Windows is beside the git on PATH. A stand-in Node can't start as itself, such as java.exe given
  // -version, which Node reads as a bad option of its own before the marker runs, shows in what the run says by its path.
  // A run whose tools folder lacks the pinned lsc installs it, so it looks npm up; the others reach the pinned lsc. On
  // Windows the install runs npm's own npm-cli.js with this Node.js, which looks nothing up, so that run is elsewhere only.
  const noLsc = { PDD_KIT_TOOLS_HOME: join(home, "tools-without-lsc") };
  const runs: [string[], string[] | RegExp, NodeJS.ProcessEnv?][] = [
    [[pddKit, "tool", "backend", "a.ts::f"], ["lsc"]],
    ...process.platform === "win32" ? [] : [[[pddKit, "tool", "backend", "a.ts::f"], ["npm"], noLsc] as [string[], string[], NodeJS.ProcessEnv]],
    // Where pulse-c doesn't install, such as Windows, pdd-kit refuses the C unit before it looks anything up.
    ...palInstalls() ? [[[pddKit, "tool", "backend", "a.c::f"], ["sh"]] as [string[], string[]]] : [],
    [[pddKit, "tool", "backend", "src/lib.rs::f"], ["node"]],
    [[pddKit, "tool", "lemmascript", "trust", "a.ts"], ["git", "lsc"]],
    [[pddKit, "tool", "lemmascript", "report", "a.ts"], ["lsc"]],
    [[pddKit, "tool", "verus", "trust", "--crate", "."], /cargo couldn't start in \S+ \(cargo isn't in any absolute folder of PATH, so it wasn't started\)/],
    [[pddKit, "tool", "tla", "tlc", "Spec.tla"], ["java"]],
    [[join(planted, ".github", "pdd-kit", "trust-gate.mjs"), "lemmascript", "a.ts"], ["git", "lsc"]],
  ];
  for (const [args, reached, changed] of runs) {
    await rm(join(standIns, "started"), { force: true });
    const run = spawnSync(process.execPath, args, { cwd: planted, env: { ...env, ...changed }, encoding: "utf8", timeout: 120_000, windowsHide: true });
    const what = `${relative(repository, args[0]!)} ${args.slice(1).join(" ")}${changed ? " with no pinned lsc installed" : ""}`;
    const output = `${run.stdout}${run.stderr}`;
    assert.equal(run.error, undefined, `${what}: ${run.error?.message}`);
    assert.deepEqual(startedNames.filter(ran), [], `${what} ran a program the project holds:\n${output}`);
    const named = startedNames.some(name => output.toLowerCase().includes(`${join(standIns, name)}.exe`.toLowerCase()));
    if (process.platform === "win32") assert.ok(started().size > 0 || named || /isn't in any absolute folder of PATH|is no program file PATH names/.test(output), `${what} looked no program up:\n${output}`);
    else if (reached instanceof RegExp) assert.match(output, reached, what);
    else assert.deepEqual(reached.filter(name => !started().has(name)), [], `${what} started ${[...started()].join(", ") || "nothing"}:\n${output}`);
  }
});

/** The programs the Verus install and ready check find in the system's own folders, by the names a planted copy would take. */
const systemNames = ["awk", "curl", "cygpath", "find", "getconf", "git", "grep", "ldd", "mkdir", "mktemp", "mv", "od", "printf", "rm", "sed", "sha256sum", "shasum", "tr", "uname", "unzip"];

test("every setup and CI step that runs a program through system_run or system_program defines them first, so none fails as a command not found", () => {
  // systemLine reads uname and ldd through system_run, so a step that takes systemLine needs systemProgramLine before it:
  // where the machine is read for real, as on a musl Linux, a step without it stops at once, a command not found.
  const missing: string[] = [];
  for (const backend of registry) {
    const steps = [...backend.setup.install.map((command, i) => [`setup ${i}`, command] as const), ...[...backend.ci.install, ...backend.ci.steps].map(step => [step.name, step.run] as const)];
    for (const [name, command] of steps) {
      const script = command.argv.at(-1) ?? "";
      const used = ["system_run ", "system_program "].map(word => script.indexOf(word)).filter(at => at >= 0);
      if (used.length === 0) continue;
      const defined = script.indexOf("system_program() {");
      if (defined < 0 || Math.min(...used) < defined) missing.push(`${backend.id}: ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("the Verus install and its ready check run the system's own curl, unzip and git, never one a folder early in PATH holds", posixOnly, async () => {
  // A folder first on PATH, absolute and again as the folder each runs in, holding a program of each name that leaves a
  // mark and fails: what a project's folder on PATH could hold. The mark is written by its path, with no program, since
  // PATH names no other folder.
  const planted = await realpath(temporary("pdd-kit-planted-path-"));
  for (const name of systemNames) await writeFile(join(planted, name), `#!/bin/sh\n: > ${JSON.stringify(join(planted, `ran-${name}`))}\nexit 1\n`, { mode: 0o755 });
  const ran = (name: string) => existsSync(join(planted, `ran-${name}`));
  const root = await realpath(temporary("pdd-kit-planted-verus-"));
  const version = "0.2099.01.01.0000000";
  const bundle = `verus-${verusBundleName()}`;
  const archive = zip([
    { name: `${bundle}/`, mode: 0o40755 },
    { name: `${bundle}/verus`, content: "#!/bin/sh\necho verus\n", mode: 0o100755 },
  ]);
  await mkdir(join(root, "releases", "release", version), { recursive: true });
  await writeFile(join(root, "releases", "release", version, `verus-${version}-${verusBundleName()}.zip`), archive);
  const env = {
    PATH: [planted, "", "."].join(delimiter), HOME: root, TMPDIR: temporary("pdd-kit-planted-verus-tmp-"),
    PDD_KIT_TOOLS_HOME: join(root, "tools"), VERUS_RELEASES_URL: `file://${join(root, "releases")}`,
  };
  const plantedRan = () => systemNames.filter(ran);
  // The install downloads with curl and unpacks with unzip.
  const release = { version, sha256: { [platformOf()]: createHash("sha256").update(archive).digest("hex") } };
  const install = spawnSync("/bin/sh", ["-c", verusInstallLines(release).join("\n")], { cwd: planted, env, encoding: "utf8" });
  assert.deepEqual(plantedRan(), [], `the install ran a program the folder first on PATH holds:\n${install.stderr}`);
  assert.equal(install.status, 0, install.stderr);
  assert.ok(existsSync(join(root, "tools", "verus", version, ".verus", bundle, "verus")), "the system's curl and unzip installed it");
  // The ready check lists the crates with git, once it finds the pinned release in the tools folder.
  const pinned = join(root, "tools", "verus", verusRelease.version, ".verus", bundle);
  await mkdir(pinned, { recursive: true });
  await writeFile(join(pinned, "verus"), "#!/bin/sh\n", { mode: 0o755 });
  await writeFile(join(pinned, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit: verusRelease.commit } }));
  const ready = spawnSync("/bin/sh", verus.setup.ready.argv.slice(1), { cwd: planted, env, encoding: "utf8" });
  assert.deepEqual(plantedRan(), [], `the ready check ran a program the folder first on PATH holds:\n${ready.stderr}`);
  assert.match(ready.stderr, /no crate sets \[package\.metadata\.verus\] yet/, "it listed the crates with the system's git, and found none set up");
});
