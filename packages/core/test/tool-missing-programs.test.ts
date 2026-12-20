import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { fakeLscPackage } from "./support/lemmascript-project.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { verifierCurl } from "./support/offline-tools.ts";

const bin = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "bin", "pdd-kit.mjs");
const posix = { skip: process.platform === "win32" ? "the programs are found on a POSIX PATH here" : false };

test("a tool whose program isn't installed exits 1 with the fix instead of a report of nothing", posix, async t => {
  const home = temporary("pdd-kit-no-programs-");
  t.after(() => rm(home, { recursive: true, force: true }));
  const onlyNode = join(home, "bin");
  await mkdir(onlyNode);
  await symlink(process.execPath, join(onlyNode, "node"));
  await writeFile(join(home, "a.c"), "int f(int x) { return x; }\n");
  await writeFile(join(home, "a.cs"), "class A {}\n");
  await writeFile(join(home, "a.ts"), "export function f(x: number): number { return x; }\n");
  const run = (args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>(done => {
    execFile(process.execPath, [bin, "tool", ...args], { cwd: home, env: { HOME: home, PATH: onlyNode, PDD_KIT_TOOLS_HOME: join(home, "tools"), NODE_OPTIONS: verifierCurl, PDD_TEST_CURL_MISSING: "1" }, timeout: 120_000 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }));
  });
  const cases: [string[], RegExp][] = [
    [["verus", "report", "--crate", home], /^verus report couldn't run: cargo isn't installed or isn't on PATH \(.+\)\. Install Rust with rustup; pdd-setup installs the toolchain Verus pins\.\n$/],
    [["verus", "build", "--crate", home], /^verus build couldn't run: cargo isn't installed or isn't on PATH /],
    [["lemmascript", "report", "a.ts"], /^lemmascript report couldn't run: lemmascript \S+ isn't installed.*githubnext\/pdd-kit.*there is no curl in the system's folders/],
    [["pulse-c", "survey", "a.c"], /^pulse-c survey couldn't run: PAL isn't built at \S+\. Run pdd-setup, which installs PAL at [0-9a-f]{40}\.\n$/],
    [["pulse-c", "report", "a.c"], /^pulse-c report couldn't run: PAL isn't built at \S+\. Run pdd-setup/],
    [["pulse-csharp", "report", "a.cs"], /^pulse-csharp report couldn't run: palcs isn't built at \S+\. Run pdd-kit tool pulse-csharp install to install the pinned palcs archive\.\n$/],
    [["pulse-csharp", "il", "a.cs"], /^pulse-csharp il couldn't run: dotnet isn't on PATH: install \.NET SDK \d+\.\d+\.\d+ exactly \(pdd-setup does/],
  ];
  for (const [args, message] of cases) {
    const result = await run(args);
    assert.equal(result.code, 1, `${args.join(" ")}: ${result.stdout}${result.stderr}`);
    assert.equal(result.stdout, "", args.join(" "));
    assert.match(result.stderr, message, args.join(" "));
  }
});

test("a program a checkout should hold that is a folder, can't be run, or can't start exits 1 naming that, never a report of nothing", posix, async t => {
  const home = temporary("pdd-kit-unrunnable-");
  t.after(() => rm(home, { recursive: true, force: true }));
  const onlyNode = join(home, "bin");
  await mkdir(onlyNode);
  await symlink(process.execPath, join(onlyNode, "node"));
  await writeFile(join(home, "a.c"), "int f(int x) { return x; }\n");
  await writeFile(join(home, "a.cs"), "class A {}\n");
  const pal = join(home, "pal", "target", "debug", "pal");
  // palcs runs as palcs.dll, an assembly the pinned SDK's dotnet runs, which needs no execute permission of its own.
  const palcs = join(home, "palcs", "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs.dll");
  const run = (args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>(done => {
    execFile(process.execPath, [bin, "tool", ...args], { cwd: home, env: { HOME: home, PATH: onlyNode, PDD_KIT_TOOLS_HOME: join(home, "tools"), PDD_KIT_PAL_HOME: join(home, "pal"), PDD_KIT_PALCS_HOME: join(home, "palcs") }, timeout: 120_000 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }));
  });
  const check = async (what: string, message: RegExp, commands = [["pulse-c", "survey", "a.c"], ["pulse-c", "report", "a.c"], ["pulse-csharp", "report", "a.cs"]]) => {
    for (const args of commands) {
      const result = await run(args);
      assert.equal(result.code, 1, `${what}, ${args.join(" ")}: ${result.stdout}${result.stderr}`);
      assert.equal(result.stdout, "", `${what}, ${args.join(" ")}`);
      assert.match(result.stderr, message, `${what}, ${args.join(" ")}`);
      assert.match(result.stderr, args[0] === "pulse-csharp" ? /Run pdd-kit tool pulse-csharp install/ : /Run pdd-setup, which /, `${what}, ${args.join(" ")}: the fix`);
    }
  };
  await mkdir(pal, { recursive: true });
  await mkdir(palcs, { recursive: true });
  await check("a folder at the program's path", /isn't built at \S+: a folder is there, not the program\./);
  for (const path of [pal, palcs]) {
    await rm(path, { recursive: true });
    await writeFile(path, "#!/bin/sh\n");
  }
  const pulseC = [["pulse-c", "survey", "a.c"], ["pulse-c", "report", "a.c"]];
  await check("a file without execute permission", /can't be run: the file has no execute permission for this user\./, pulseC);
  await writeFile(pal, "#!/no/such/interpreter\n");
  await chmod(pal, 0o755);
  await check("a program that can't start", /at \S+ couldn't start \(.*ENOENT.*\)\./, pulseC);
  // A built palcs.dll, and no pinned SDK in the tools folder to run it, which setup's install can't download with no curl
  // on PATH: the report stops naming the SDK, and palcs runs on nothing else.
  const noSdk = await run(["pulse-csharp", "report", "a.cs"]);
  assert.equal(noSdk.code, 1, `${noSdk.stdout}${noSdk.stderr}`);
  assert.equal(noSdk.stdout, "");
  assert.match(noSdk.stderr, /^pulse-csharp report couldn't run: palcs runs only on \.NET SDK \d+\.\d+\.\d+ in \S+, which doesn't have it, and installing it there failed: /);
});

test("a folder option that names no folder exits 2 naming the folder, even with the program installed", posix, async t => {
  const home = temporary("pdd-kit-no-folder-");
  t.after(() => rm(home, { recursive: true, force: true }));
  const programs = join(home, "bin");
  await mkdir(programs);
  await symlink(process.execPath, join(programs, "node"));
  for (const name of ["cargo"]) await writeFile(join(programs, name), "#!/bin/sh\necho \"$0 1.0.0\"\n", { mode: 0o755 });
  const absent = join(home, "absent");
  const run = (args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>(done => {
    execFile(process.execPath, [bin, "tool", ...args], { cwd: home, env: { HOME: home, PATH: programs, PDD_KIT_TOOLS_HOME: join(home, "tools") }, timeout: 120_000 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }));
  });
  for (const [args, option] of [[["verus", "report", "--crate", absent], "--crate"], [["verus", "build", "--crate", absent], "--crate"]] as const) {
    const result = await run([...args]);
    assert.equal(result.code, 2, `${args.join(" ")}: ${result.stdout}${result.stderr}`);
    assert.equal(result.stdout, "", args.join(" "));
    assert.ok(result.stderr.startsWith(`${option} ${absent} isn't a folder. Name the folder that holds the project.`), `${args.join(" ")}: ${result.stderr}`);
    assert.doesNotMatch(result.stderr, /isn't installed/, `${args.join(" ")}: the program is installed`);
  }
});

test("a program a tool runs is probed with --version alone, nothing that builds", posix, async t => {
  const home = temporary("pdd-kit-probed-programs-");
  t.after(() => rm(home, { recursive: true, force: true }));
  const onlyNode = join(home, "bin");
  await mkdir(onlyNode);
  await symlink(process.execPath, join(onlyNode, "node"));
  await writeFile(join(home, "a.ts"), "export function f(x: number): number { return x; }\n");
  const calls = join(home, "calls.log");
  // Each stand-in records how it was called and fails, so a tool goes no further than its first call.
  for (const name of ["cargo"]) {
    await writeFile(join(onlyNode, name), `#!/bin/sh\necho "${name} $*" >> ${JSON.stringify(calls)}\necho "${name}: broken setup" >&2\nexit 1\n`);
    await chmod(join(onlyNode, name), 0o755);
  }
  const run = (args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>(done => {
    execFile(process.execPath, [bin, "tool", ...args], { cwd: home, env: { HOME: home, PATH: onlyNode, PDD_KIT_TOOLS_HOME: join(home, "tools") }, timeout: 120_000 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }));
  });
  const firstCall = async (args: string[]) => {
    await rm(calls, { force: true });
    const result = await run(args);
    return { ...result, first: (await readFile(calls, "utf8").catch(() => "")).split("\n")[0] };
  };
  assert.equal((await firstCall(["verus", "report", "--crate", home])).first, "cargo --version");
});

test("lemmascript report with an lsc that starts but whose version fails reports what lsc said, never that lsc isn't installed", { skip: posix.skip || needsNativeAddon }, async t => {
  const home = temporary("pdd-kit-lsc-fails-");
  t.after(() => rm(home, { recursive: true, force: true }));
  const onlyNode = join(home, "bin");
  await mkdir(onlyNode);
  await symlink(process.execPath, join(onlyNode, "node"));
  await writeFile(join(home, "a.ts"), "export function f(x: number): number { return x; }\n");
  const calls = join(home, "calls.log");
  // The pinned lsc where pdd-kit installs it, which starts and fails.
  await fakeLscPackage(join(home, "tools"), `require("node:fs").appendFileSync(${JSON.stringify(calls)}, ["lsc", ...process.argv.slice(2)].join(" ") + "\\n");\nconsole.error("lsc: broken setup");\nprocess.exit(1);`);
  const lsc = await new Promise<{ code: number; stdout: string; stderr: string }>(done => {
    execFile(process.execPath, [bin, "tool", "lemmascript", "report", "a.ts"], { cwd: home, env: { HOME: home, PATH: onlyNode, PDD_KIT_TOOLS_HOME: join(home, "tools") }, timeout: 120_000 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }));
  });
  assert.equal((await readFile(calls, "utf8")).split("\n")[0], "lsc version", "probed with version alone");
  assert.doesNotMatch(`${lsc.stdout}${lsc.stderr}`, /isn't installed/, "lsc started, so it is installed");
  assert.match(lsc.stdout, /^PROBLEM lsc isn't available: .*broken setup/m, "the report says what lsc said");
});
