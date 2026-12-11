import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { eventually, untilExit, untilFile } from "./support/eventually.ts";
import { home, setVariables, shortSocketFolder, temporary, withVariables } from "./support/hermetic.ts";

const hermetic = new URL("./support/hermetic.ts", import.meta.url).href;
const windows = process.platform === "win32";

test("a test file's process gets a temporary folder of its own behind a link, beside its runner's, and removes it and its short socket folders when it exits", () => {
  const script = [
    'import { execFileSync } from "node:child_process";',
    'import { realpathSync } from "node:fs";',
    'import { tmpdir } from "node:os";',
    `import { shortSocketFolder, temporary } from ${JSON.stringify(hermetic)};`,
    `const child = execFileSync(process.execPath, ["--import", ${JSON.stringify(hermetic)}, "-p", "require('node:os').tmpdir()"], { encoding: "utf8" }).trim();`,
    "console.log(JSON.stringify({ folder: tmpdir(), real: realpathSync(tmpdir()), child, made: [temporary(), shortSocketFolder()] }));",
  ].join("\n");
  const { folder, real, child, made } = JSON.parse(execFileSync(process.execPath, ["--import", hermetic, "--input-type=module", "-e", script], { encoding: "utf8" })) as { folder: string; real: string; child: string; made: string[] };
  assert.notEqual(real, folder, "the folder's real path differs from the path it's reached by");
  assert.ok(!child.startsWith(folder), `${child} is beside ${folder}, not inside it`);
  assert.equal(child.length, folder.length, "a path doesn't grow at each level");
  assert.deepEqual([folder, child, ...made].filter(path => existsSync(path)), [], "each process removed its folders when it exited");
});

// A runner's temporary folder can sit inside a git checkout, as one an agent keeps in its worktree does. A folder made
// there belongs to the checkout, reached through this process's link, so pdd-kit reads a project in it as the checkout's
// and refuses the link: a test's outcome would hang on where the runner keeps its temporary folder.
test("a test file's process makes its temporary folder outside any git checkout, wherever its runner keeps its own", () => {
  const checkout = temporary("pdd-kit-checkout-");
  mkdirSync(join(checkout, ".git"));
  const runner = join(checkout, "scratch");
  mkdirSync(runner);
  // The runner's folder named as it is, and through a link outside the checkout that leads into it.
  const outside = temporary("pdd-kit-runner-link-");
  symlinkSync(runner, join(outside, "tmp"), "junction");
  const real = realpathSync(checkout);
  for (const named of [runner, join(outside, "tmp")]) {
    const env = { ...process.env, TMPDIR: named, TEMP: named, TMP: named };
    // Where the process's folder really is, which it removes when it exits.
    const folder = execFileSync(process.execPath, ["--import", hermetic, "-e", "console.log(require('node:fs').realpathSync(require('node:os').tmpdir()))"], { env, encoding: "utf8" }).trim().split("\n").at(-1)!;
    assert.ok(!folder.startsWith(real), `${folder}, for a runner's ${named}, is outside the checkout ${real}`);
    for (let at = folder; dirname(at) !== at; at = dirname(at)) assert.ok(!existsSync(join(at, ".git")), `no checkout holds ${folder}: ${at} has a .git`);
  }
});

// On Windows the system's own temporary folder is LOCALAPPDATA's: with it inside a checkout too, no folder keeps a test's
// outcome its own, so the process stops and names both, never falling back to the runner's.
test("with the runner's and the system's temporary folders both inside a checkout, a test file's process stops and names them", { skip: !windows && "the system's temporary folder is /tmp, which a test can't place in a checkout" }, () => {
  const checkout = temporary("pdd-kit-checkout-");
  mkdirSync(join(checkout, ".git"));
  for (const folder of ["scratch", join("local", "Temp")]) mkdirSync(join(checkout, folder), { recursive: true });
  const runner = join(checkout, "scratch");
  const env = { ...process.env, TEMP: runner, TMP: runner, LOCALAPPDATA: join(checkout, "local") };
  const run = spawnSync(process.execPath, ["--import", hermetic, "-e", "console.log('ran')"], { env, encoding: "utf8" });
  assert.notEqual(run.status, 0, run.stdout);
  assert.match(run.stderr, /The tests need a temporary folder outside any git checkout, and the runner's \(.*scratch\) and the system's \(.*Temp\) are both inside one: point TEMP at a folder outside it\./);
});

test("temporary() makes a new, empty folder for each call in the same place, whatever its prefix, and refuses a prefix that is a path", () => {
  const made = [temporary(), temporary("named-"), temporary(".."), temporary("."), temporary("")];
  for (const folder of made) assert.deepEqual(readdirSync(folder), []);
  assert.equal(new Set(made).size, made.length);
  assert.deepEqual(made.map(folder => dirname(folder)), made.map(() => dirname(made[0]!)), "each folder is in this process's temporary folder");
  for (const path of ["../outside-", "nested/inside-", "..\\outside-"]) assert.throws(() => temporary(path), /takes the start of a folder's name, not a path/);
});

test("a folder from temporary() or shortSocketFolder() is there for the test's after hooks, in a test that was cancelled too", () => {
  const fixture = join(temporary(), "cancelled.test.mjs");
  writeFileSync(fixture, [
    'import { existsSync } from "node:fs";',
    'import { test } from "node:test";',
    `import { shortSocketFolder, temporary } from ${JSON.stringify(hermetic)};`,
    "const stop = new AbortController();",
    'test("a test cancelled while it runs", { signal: stop.signal }, t => {',
    "  const folders = [temporary(), shortSocketFolder()];",
    "  t.after(() => console.log(`after hook sees its folders: ${folders.every(folder => existsSync(folder))}`));",
    "  stop.abort();",
    "  return new Promise(() => {});",
    "});",
  ].join("\n"));
  // A test runner of its own, not one inside this file's: Node skips a run whose environment says it's inside a test file.
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=spec", fixture], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, encoding: "utf8" });
  assert.match(run.stdout, /after hook sees its folders: true/, run.stdout + run.stderr);
});

test("a run leaves nothing in its runner's temporary folder when a test fails, or when SIGINT, SIGTERM or SIGHUP stops a test file's process, which the signal still stops, after a signal another listener caught too", async t => {
  const fixtures = temporary();
  const ready = join(fixtures, "ready.json");
  const fixture = join(fixtures, "folders.test.mjs");
  writeFileSync(fixture, [
    'import { renameSync, writeFileSync } from "node:fs";',
    'import { test } from "node:test";',
    `import { shortSocketFolder, temporary } from ${JSON.stringify(hermetic)};`,
    'test("makes its folders, then fails or waits to be stopped", async () => {',
    "  temporary();",
    "  const short = shortSocketFolder();",
    '  if (process.env.END === "caught") process.once("SIGINT", () => writeFileSync(`${process.env.READY}.caught`, ""));',
    "  writeFileSync(`${process.env.READY}.part`, JSON.stringify({ pid: process.pid, short }));",
    "  renameSync(`${process.env.READY}.part`, process.env.READY);",
    '  if (process.env.END === "fail") throw new Error("the test fails");',
    "  await new Promise(resolve => setTimeout(resolve, 30_000));",
    "});",
  ].join("\n"));
  // How a run of the fixture ends, and what it leaves: anything in its runner's temporary folder, and the short socket
  // folder if it's still there. A test file's process the signal didn't stop would pass once its wait is over. "caught"
  // sends SIGINT twice: the fixture's own listener catches the first and the process goes on, and the second stops it.
  const leftover = async (end: "fail" | "caught" | NodeJS.Signals): Promise<{ code: number | null; left: string[] }> => {
    const runner = temporary("pdd-kit-runner-");
    for (const file of [ready, `${ready}.caught`]) rmSync(file, { force: true });
    const env = { ...process.env, NODE_TEST_CONTEXT: undefined, TMPDIR: runner, TEMP: runner, TMP: runner, READY: ready, END: end };
    const run = spawn(process.execPath, ["--import", hermetic, "--test", "--test-force-exit", fixture], { env, stdio: "ignore" });
    t.after(() => run.kill("SIGKILL"));
    await eventually(() => existsSync(ready) || run.exitCode !== null || run.signalCode !== null, t);
    assert.ok(existsSync(ready), `the fixture's test ran and made its folders (${end})`);
    const { pid, short } = JSON.parse(readFileSync(ready, "utf8")) as { pid: number; short: string };
    if (end === "caught") {
      process.kill(pid, "SIGINT");
      await untilFile(`${ready}.caught`, t);
      process.kill(pid, "SIGINT");
    } else if (end !== "fail") process.kill(pid, end);
    const { code } = await untilExit(run, t);
    return { code, left: [...readdirSync(runner), ...(existsSync(short) ? [short] : [])] };
  };
  assert.deepEqual(await leftover("fail"), { code: 1, left: [] }, "a failing test");
  if (windows) return;
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) assert.deepEqual(await leftover(signal), { code: 1, left: [] }, `a test file's process stopped by ${signal}`);
  assert.deepEqual(await leftover("caught"), { code: 1, left: [] }, "a test file's process stopped by a second SIGINT, after its own listener caught the first");
});

test("home() is a home a git commit takes its author from, whose shell start-up files are empty", () => {
  const folder = home();
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))), HOME: folder, USERPROFILE: folder, XDG_CONFIG_HOME: join(folder, ".config") };
  const repository = temporary();
  const git = (...args: string[]) => execFileSync("git", ["-C", repository, ...args], { env, encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "first");
  assert.equal(git("log", "-1", "--format=%an <%ae>"), "pdd-kit tests <tests@example.com>");
  // Empty, not missing, so a program that starts bash without --norc and --noprofile reads nothing of the person's there.
  for (const file of [".bashrc", ".profile"]) assert.equal(readFileSync(join(folder, file), "utf8"), "", file);
});

test("shortSocketFolder() holds a Unix socket with an 80-byte name, however long the runner's temporary folder", { skip: windows && "Windows names its pipes, not folders" }, async () => {
  const folder = shortSocketFolder();
  assert.ok(statSync(folder).isDirectory());
  const server = createServer();
  await new Promise<void>((listening, failed) => server.once("error", failed).listen(join(folder, "s".repeat(80)), listening));
  await new Promise(closed => server.close(closed));
});

test("setVariables gives a test's variables back the values they had before it first set them, however often it set them; withVariables once its run settles", async () => {
  process.env.PDD_KIT_HERMETIC_A = "before";
  delete process.env.PDD_KIT_HERMETIC_B;
  const hooks: Array<() => void> = [];
  const t = { after: (hook: () => void) => void hooks.push(hook) };
  setVariables(t, { PDD_KIT_HERMETIC_A: "first", PDD_KIT_HERMETIC_B: "set" });
  setVariables(t, { PDD_KIT_HERMETIC_A: undefined });
  setVariables(t, { PDD_KIT_HERMETIC_A: "last" });
  assert.deepEqual([process.env.PDD_KIT_HERMETIC_A, process.env.PDD_KIT_HERMETIC_B], ["last", "set"]);
  assert.equal(hooks.length, 1, "one hook puts back all of a test's variables");
  hooks[0]!();
  assert.deepEqual([process.env.PDD_KIT_HERMETIC_A, "PDD_KIT_HERMETIC_B" in process.env], ["before", false]);
  await assert.rejects(withVariables({ PDD_KIT_HERMETIC_A: undefined, PDD_KIT_HERMETIC_B: "inside" }, async () => {
    assert.deepEqual(["PDD_KIT_HERMETIC_A" in process.env, process.env.PDD_KIT_HERMETIC_B], [false, "inside"]);
    throw new Error("the run failed");
  }), /the run failed/);
  assert.deepEqual([process.env.PDD_KIT_HERMETIC_A, "PDD_KIT_HERMETIC_B" in process.env], ["before", false]);
  delete process.env.PDD_KIT_HERMETIC_A;
});

test("where the environment reads names in any case, as Windows' does, setVariables saves a variable once however a test spells it, so PATH set as PATH and then as Path ends as it began", () => {
  const real = process.env;
  const store: Record<string, string> = { Path: "original" };
  const named = (key: string | symbol) => typeof key === "string" ? Object.keys(store).find(own => own.toUpperCase() === key.toUpperCase()) ?? key : key;
  process.env = new Proxy(store, {
    get: (target, key) => typeof key === "string" ? target[named(key) as string] : undefined,
    set: (target, key, value) => { target[named(key) as string] = String(value); return true; },
    deleteProperty: (target, key) => delete target[named(key) as string],
    has: (target, key) => named(key) in target,
  }) as NodeJS.ProcessEnv;
  try {
    const hooks: Array<() => void> = [];
    const t = { after: (hook: () => void) => void hooks.push(hook) };
    setVariables(t, { PATH: "first" });
    setVariables(t, { Path: "second" });
    assert.equal(store.Path, "second");
    hooks[0]!();
    assert.deepEqual(store, { Path: "original" }, "one variable, back to its value before the test");
  } finally {
    process.env = real;
  }
});

test("a test file's process gets a home of its own, HOME, USERPROFILE and the XDG folders, that os.homedir() reads too, and keeps the person's rustup and Elan homes and pdd-kit's tools folder", () => {
  const person = temporary("pdd-kit-person-");
  const script = [
    'import { existsSync } from "node:fs";',
    'import { homedir } from "node:os";',
    'import { join } from "node:path";',
    `import { personal } from ${JSON.stringify(hermetic)};`,
    "const env = process.env;",
    'console.log(JSON.stringify({ homedir: homedir(), personal, home: env.HOME, profile: env.USERPROFILE, config: env.XDG_CONFIG_HOME, state: env.XDG_STATE_HOME, rustup: env.RUSTUP_HOME, elan: env.ELAN_HOME, cargo: env.CARGO_HOME, tools: env.PDD_KIT_TOOLS_HOME, identity: existsSync(join(env.HOME, ".gitconfig")) }));',
  ].join("\n");
  const env = { ...process.env, HOME: person, USERPROFILE: person, RUSTUP_HOME: undefined, ELAN_HOME: undefined, CARGO_HOME: undefined, PDD_KIT_TOOLS_HOME: undefined };
  const seen = JSON.parse(execFileSync(process.execPath, ["--import", hermetic, "--input-type=module", "-e", script], { env, encoding: "utf8" })) as Record<string, string | undefined> & { personal: Record<string, string>; identity: boolean };
  assert.notEqual(seen.home, person, "HOME is the process's own");
  assert.deepEqual([seen.homedir, seen.profile, seen.config, seen.state], [seen.home, seen.home, join(seen.home!, ".config"), join(seen.home!, ".local", "state")]);
  assert.equal(seen.identity, true, "a home() of its own, with a git identity");
  assert.deepEqual([seen.rustup, seen.elan, seen.tools, seen.cargo], [join(person, ".rustup"), join(person, ".elan"), join(person, ".pdd-kit", "tools"), undefined], "rustup's and Elan's homes and pdd-kit's tools folder stay the person's; Cargo's home isn't set");
  assert.deepEqual(seen.personal, { home: person, rustup: join(person, ".rustup"), cargo: join(person, ".cargo"), elan: join(person, ".elan"), tools: join(person, ".pdd-kit", "tools") });
});

test("a test file's process keeps none of the runner's Cargo and Rust build settings, its build folder, target, profiles, linkers, flags, aliases, rustc and wrappers, which personal.cargoTarget's build folder aside no test reads, and keeps its Cargo home", () => {
  const script = [
    `import { personal } from ${JSON.stringify(hermetic)};`,
    'console.log(JSON.stringify({ cargoTarget: personal.cargoTarget, build: Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(?:CARGO|RUST)/i.test(name))) }));',
  ].join("\n");
  const build = temporary("pdd-kit-cargo-target-");
  const cargoHome = temporary("pdd-kit-cargo-home-");
  const settings = {
    CARGO_TARGET_DIR: build, CARGO_BUILD_TARGET: "x86_64-unknown-linux-gnu", CARGO_BUILD_RUSTFLAGS: "-Dwarnings", CARGO_ENCODED_RUSTFLAGS: "-Dwarnings",
    CARGO_PROFILE_DEV_DEBUG: "0", CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER: "cc", CARGO_HOST_LINKER: "cc", CARGO_UNSTABLE_BUILD_STD: "core", CARGO_ALIAS_VERUS: "build",
    RUSTC: "rustc", RUSTC_WRAPPER: "sccache", RUSTC_WORKSPACE_WRAPPER: "clippy-driver", RUSTFLAGS: "-Dwarnings", RUSTDOCFLAGS: "-Dwarnings",
  };
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:CARGO|RUST)/i.test(name)));
  const homes = { CARGO_HOME: cargoHome, RUSTUP_HOME: temporary("pdd-kit-rustup-home-"), RUSTUP_TOOLCHAIN: "1.100.0" };
  const seen = JSON.parse(execFileSync(process.execPath, ["--import", hermetic, "--input-type=module", "-e", script], { env: { ...inherited, ...settings, ...homes }, encoding: "utf8" }));
  assert.deepEqual(seen, { cargoTarget: build, build: homes }, "the Cargo and rustup homes and the toolchain stay");
});

test("an environment that already holds the case probe's lower-case name still reads as one that tells names apart, so two names differing only in case each get their value back", { skip: windows && "Windows reads a name in any case" }, () => {
  process.env.pdd_kit_hermetic_case_probe = "1";
  delete process.env.PDD_KIT_HERMETIC_TWIN;
  process.env.pdd_kit_hermetic_twin = "lower";
  const hooks: Array<() => void> = [];
  const t = { after: (hook: () => void) => void hooks.push(hook) };
  try {
    setVariables(t, { PDD_KIT_HERMETIC_TWIN: "upper set" });
    setVariables(t, { pdd_kit_hermetic_twin: "lower set" });
    hooks[0]!();
    assert.deepEqual([process.env.PDD_KIT_HERMETIC_TWIN, process.env.pdd_kit_hermetic_twin], [undefined, "lower"], "each name back to what it was");
  } finally {
    delete process.env.pdd_kit_hermetic_case_probe;
    delete process.env.pdd_kit_hermetic_twin;
    delete process.env.PDD_KIT_HERMETIC_TWIN;
  }
});

test("preloaded, hermetic.ts fails a test file whose module never ran to its end, as --test-force-exit leaves one with a module-level await after a test in it or in a module it imports, and passes one that registers every test first, #! line and all", () => {
  const dir = temporary("pdd-kit-force-exit-");
  // Each late await never settles: once the tests before it are done, --test-force-exit ends the file there, every time.
  writeFileSync(join(dir, "late.test.mjs"), 'import { test } from "node:test";\ntest("first", () => {});\nawait new Promise(() => {});\ntest("second", () => {});\n');
  writeFileSync(join(dir, "helper.mjs"), 'import { test } from "node:test";\ntest("the helper\'s", () => {});\nawait new Promise(() => {});\n');
  writeFileSync(join(dir, "imports.test.mjs"), 'import "./helper.mjs";\nimport { test } from "node:test";\ntest("the file\'s own", () => { throw new Error("it never runs"); });\n');
  writeFileSync(join(dir, "early.test.mjs"), '#!/usr/bin/env node\nimport { test } from "node:test";\nawait new Promise(resolve => setImmediate(resolve));\ntest("first", () => {});\ntest("second", () => {});\n');
  // A test runner of its own, not one inside this file's: Node skips a run whose environment says it's inside a test file.
  const run = (file: string) => spawnSync(process.execPath, ["--import", hermetic, "--test", "--test-force-exit", "--test-reporter=spec", file], { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined }, encoding: "utf8" });
  for (const file of ["late.test.mjs", "imports.test.mjs"]) {
    const ran = run(file);
    assert.notEqual(ran.status, 0, ran.stdout + ran.stderr);
    assert.match(ran.stdout + ran.stderr, new RegExp(`${file.replace(".", "\\.")} ended before the end of its module ran, so the tests after that point never ran`));
  }
  const early = run("early.test.mjs");
  assert.equal(early.status, 0, early.stdout + early.stderr);
  assert.match(early.stdout, /ℹ tests 2\n/);
  assert.doesNotMatch(early.stdout + early.stderr, /DeprecationWarning/, "its hooks run in the process, through registerHooks, which no Node version deprecates");
});

test("preloaded, hermetic.ts leaves a test file that already failed with its own failure and exit code, not one it says a late await caused", () => {
  const dir = temporary("pdd-kit-load-fails-");
  writeFileSync(join(dir, "syntax.test.mjs"), 'import { test } from "node:test";\ntest("first", () => {});\nconst x = ;\n');
  writeFileSync(join(dir, "exits.test.mjs"), 'import { test } from "node:test";\ntest("first", () => {});\nprocess.exit(2);\n');
  const env = { ...process.env, NODE_TEST_CONTEXT: undefined };
  for (const file of ["syntax.test.mjs", "exits.test.mjs"]) {
    const ran = spawnSync(process.execPath, ["--import", hermetic, "--test", "--test-force-exit", "--test-reporter=spec", file], { cwd: dir, env, encoding: "utf8" });
    assert.notEqual(ran.status, 0, ran.stdout + ran.stderr);
    assert.doesNotMatch(ran.stdout + ran.stderr, /ended before the end of its module ran/, file);
  }
  const exits = spawnSync(process.execPath, ["--import", hermetic, "exits.test.mjs"], { cwd: dir, env, encoding: "utf8" });
  assert.equal(exits.status, 2, exits.stdout + exits.stderr);
});
