import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { pinnedToolHome, platformOf, requireBuild, ToolInstallStop } from "../src/backends/install.ts";
import { lscTool } from "../src/backends/lemmascript/lsc.ts";
import { lemmascriptBootstrap } from "../src/backends/lemmascript/index.ts";
import { pulseCBootstrap } from "../src/backends/pulse-c/index.ts";
import { fstarArchive, fstarBuilds, fstarChecksums, fstarInstallCommand } from "../src/backends/pulse-c/toolchain.ts";
import { dotnetInstall, palcsFStar } from "../src/backends/pulse-csharp/setup.ts";
import { registry } from "../src/backends/registry.ts";
import { rustupInstallLines } from "../src/backends/rustup.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { buildGuardLine, buildHere, patternsOf, systemLine, systemLineOf, systemProgramLine } from "../src/backends/system.ts";
import { verusInstallLines, missingVerus } from "../src/backends/verus/account.ts";
import { verusBootstrap } from "../src/backends/verus/index.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { setVariables, temporary } from "./support/hermetic.ts";
import { verifierCurl } from "./support/offline-tools.ts";
import { removeTestFolder } from "./support/test-folders.ts";
import type { Command } from "../src/backends/types.ts";

const linux = process.platform === "linux";
const onMusl = platformOf().endsWith("-musl");
const posix = process.platform !== "win32";
const skipOffMusl = onMusl ? false : "runs on a Linux whose C library is musl, as CI's Alpine job runs it";

const families: { family: string; bootstrap: Command; stop: string }[] = [
  {
    family: "verus",
    bootstrap: verusBootstrap[0]!.run,
    stop: `Verus ${verusRelease.version} has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64`,
  },
  {
    // lsc, the first step, is an npm package that runs wherever Node does: the family stops at elan, which is for Lean alone.
    family: "lemmascript",
    bootstrap: lemmascriptBootstrap[1]!.run,
    stop: "Lean 4.34.0 has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on x86_64-unknown-linux-gnu, aarch64-unknown-linux-gnu, x86_64-apple-darwin, aarch64-apple-darwin, x86_64-pc-windows-msvc",
  },
  {
    family: "pulse-c",
    bootstrap: pulseCBootstrap[0]!,
    stop: "pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt) has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on linux-x64 with glibc",
  },
  {
    family: "pulse-csharp",
    bootstrap: dotnetInstall,
    stop: "pal-csharp's Z3 5.3.0 has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-x64, darwin-arm64",
  },
];

/**
 * Runs `command`'s sh script with `$system` set to `system` instead of read from the machine, and with every download
 * program (curl, wget, the dotnet and opam installers' fetches) a stand-in that records the call and fails, as no network
 * would: the system's own curl (`system_program curl`) is taken from PATH here, so the stand-in is the only curl it can run.
 */
function runAs(command: Command, system: string | undefined) {
  const root = temporary("pdd-kit-musl-");
  try {
    const bin = join(root, "bin");
    const log = join(root, "fetched");
    spawnSync("mkdir", [bin]);
    for (const program of ["curl", "wget"]) {
      writeFileSync(join(bin, program), `#!/bin/sh\necho "${program} $*" >> "${log}"\nexit 7\n`);
      chmodSync(join(bin, program), 0o755);
    }
    let script = command.argv.at(-1)!.replaceAll("system_program curl", "command -v curl");
    if (system !== undefined) script = script.replaceAll(systemLine, `system='${system}'`).replaceAll(systemLineOf(""), `system='${system}'`);
    const ran = spawnSync("sh", ["-c", script], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, "home"), PDD_KIT_TOOLS_HOME: join(root, "tools") } });
    return { status: ran.status, stderr: ran.stderr, fetched: existsSync(log) ? readFileSync(log, "utf8") : "" };
  } finally {
    removeTestFolder(root);
  }
}

test("a Linux whose C library is musl is told apart by asking it, never by uname, alike in Node and in the sh lines an install runs", { skip: linux ? false : "a Linux test" }, () => {
  const ran = spawnSync("sh", ["-c", `${systemProgramLine}; ${systemLine}; printf '%s' "$system"`], { encoding: "utf8" });
  const uname = `${spawnSync("uname", ["-s"], { encoding: "utf8" }).stdout.trim()}-${spawnSync("uname", ["-m"], { encoding: "utf8" }).stdout.trim()}`;
  assert.equal(ran.stdout, onMusl ? `${uname}-musl` : uname, "the sh line reads the C library the platform's Node reads");
  assert.equal(platformOf().endsWith("-musl"), ran.stdout.endsWith("-musl"));
});

test("without an ldd that names its C library, a Linux is told apart by its dynamic loaders, and an install stops when they don't settle it", { skip: linux ? false : "a Linux test" }, () => {
  const root = temporary("pdd-kit-musl-ldd-");
  try {
    // ldd as a minimal image may lack it, or one that says nothing of its C library.
    for (const ldd of ["exit 127", "echo 'ldd: a C library of its own'"]) {
      writeFileSync(join(root, "ldd"), `#!/bin/sh\n${ldd}\n`);
      chmodSync(join(root, "ldd"), 0o755);
      const ran = spawnSync("sh", ["-c", `${systemLineOf("")}; printf '%s' "$system"`], { encoding: "utf8", env: { PATH: `${root}:/usr/bin:/bin` } });
      const loaders = (spawnSync("sh", ["-c", "ls /lib/ld-musl-*.so.1 /lib/ld-linux*.so.* /lib64/ld-linux*.so.* 2>/dev/null"], { encoding: "utf8" }).stdout).split("\n").filter(Boolean);
      const musl = loaders.filter(loader => loader.includes("ld-musl-")).length;
      const expected = musl === 1 && loaders.length === 1 ? "-musl" : musl === 0 && loaders.length > 0 ? "" : "-unknown-libc";
      assert.ok(ran.stdout.endsWith(`${spawnSync("uname", ["-m"], { encoding: "utf8" }).stdout.trim()}${expected}`), `${ldd}: ${ran.stdout}`);
      assert.equal(ran.stdout.endsWith("-musl"), onMusl, "the loaders say what Node says");
    }
  } finally {
    removeTestFolder(root);
  }
});

test("the Verus trust gate's copy of system.ts is the shared module as it is, below its first comment", () => {
  const body = (file: string) => readFileSync(new URL(`../src/backends/${file}`, import.meta.url), "utf8").replace(/^\/\*\*[\s\S]*?\*\/\n/, "");
  // Each copy imports the platform rules from where it sits: the Verus body is built from verus/'s modules alone.
  assert.equal(body("verus/system.ts"), body("system.ts").replace('from "./verus/platform-rules.ts";', 'from "./platform-rules.ts";'));
});

for (const { family, bootstrap, stop } of families) {
  test(`on a musl Linux, ${family}'s bootstrap stops before it downloads anything, naming the builds its pin has; on glibc it goes on to download`, { skip: posix ? false : "an sh test" }, () => {
    for (const system of ["Linux-x86_64-musl", "Linux-aarch64-musl"]) {
      const musl = runAs(bootstrap, system);
      assert.equal(musl.status, 1, musl.stderr);
      assert.equal(musl.stderr.trim(), stop.replace("MUSL", system));
      assert.equal(musl.fetched, "", "nothing was fetched");
    }
    // On glibc it goes on: it fetches what it installs, unless this machine has it already.
    const glibc = runAs(bootstrap, "Linux-x86_64");
    assert.doesNotMatch(glibc.stderr, /has no build for this machine/);
    assert.ok(glibc.fetched !== "" || glibc.status === 0, glibc.stderr);
  });
}

test("the independent pulse-c bootstrap stops before any download on Windows, where it cannot install Clang from apt", { skip: posix ? false : "an sh test" }, () => {
  for (const system of ["MINGW64_NT-10.0-26100-x86_64", "MINGW64_NT-10.0-26100-ARM64-x86_64"]) {
    const ran = runAs(pulseCBootstrap[0]!, system);
    assert.equal(ran.status, 1, ran.stderr);
    assert.equal(ran.stderr.trim(), `pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt) has no build for this machine (${system}), so nothing was installed: pdd-kit installs it on linux-x64 with glibc`);
    assert.equal(ran.fetched, "", `${system}: nothing was fetched`);
  }
});

test("pulse-c's bootstrap decides on one platform: where the guard's lookup says Linux and PATH's uname says Windows, it fetches nothing", { skip: posix ? false : "an sh test" }, () => {
  const root = temporary("pdd-kit-pulse-c-lookups-");
  try {
    const bin = join(root, "bin");
    const log = join(root, "fetched");
    spawnSync("mkdir", [bin]);
    for (const program of ["curl", "wget"]) {
      writeFileSync(join(bin, program), `#!/bin/sh\necho "${program} $*" >> "${log}"\nexit 7\n`);
      chmodSync(join(bin, program), 0o755);
    }
    writeFileSync(join(bin, "uname"), "#!/bin/sh\ncase \"$1\" in -s) echo MINGW64_NT-10.0-26100 ;; -m) echo x86_64 ;; esac\n");
    chmodSync(join(bin, "uname"), 0o755);
    const script = pulseCBootstrap[0]!.argv.at(-1)!.replaceAll("system_program curl", "command -v curl").replaceAll(systemLine, "system='Linux-x86_64'");
    const ran = spawnSync("sh", ["-c", script], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, "home"), PDD_KIT_TOOLS_HOME: join(root, "tools") } });
    assert.equal(ran.status, 1, ran.stderr);
    assert.match(ran.stderr, /has no build for this machine \(MINGW64_NT-10\.0-26100-x86_64\), so nothing was installed: pdd-kit installs it on linux-x64 with glibc$/m);
    assert.equal(existsSync(log) ? readFileSync(log, "utf8") : "", "", "nothing was fetched");
  } finally {
    removeTestFolder(root);
  }
});

test("a pin that gains a musl build installs it with no other change where the pin names its file: F*'s archive and rustup-init; a Verus digest alone names no bundle, so none is guessed", { skip: posix ? false : "an sh test" }, () => {
  const musl = "a".repeat(64);
  // Verus names a bundle by its platform, and pdd-kit doesn't know what it would name a musl one: the glibc one's name is
  // never used for it.
  const verusLines = verusInstallLines({ version: verusRelease.version, sha256: { ...verusRelease.sha256, "linux-x64-musl": musl } });
  const at = verusLines.indexOf(systemLine);
  const picked = spawnSync("sh", ["-c", [...verusLines.slice(0, at), "system='Linux-x86_64-musl'", verusLines[at + 1]!, 'printf "%s" "$pinned"'].join("\n")], { encoding: "utf8" });
  assert.equal(picked.status, 1);
  assert.match(picked.stderr, /has no build for this machine \(Linux-x86_64-musl\)/);
  assert.doesNotMatch(verusLines.join("\n"), new RegExp(musl));
  // F*'s archive, from its builds.
  const fstar = fstarInstallCommand({ ...fstarBuilds, "linux-x64-musl": { archive: "https://example.test/fstar-musl.tar.gz", checksums: fstarChecksums } });
  assert.match(runAs(fstar, "Linux-x86_64-musl").fetched, /fstar-musl\.tar\.gz/);
  assert.match(runAs(fstarInstallCommand({ "linux-x64": { archive: fstarArchive, checksums: fstarChecksums } }), "Linux-x86_64").fetched, /Linux-x86_64\.tar\.gz/);
  // rustup-init, from its pin.
  const rustup = runAs({ argv: ["sh", "-c", rustupInstallLines("rustup", "none", { version: "9.9.9", init: { "linux-x64-musl": { triple: "x86_64-unknown-linux-musl", sha256: musl } } }).join("\n")] }, "Linux-x86_64-musl");
  assert.match(rustup.fetched, /^curl /, rustup.stderr);
  // A family's guard lets a machine its main tool has a build for go on.
  const guard = runAs({ argv: ["sh", "-c", [systemLine, buildGuardLine("a tool", ["linux-x64-musl"]), "curl ok"].join("\n")] }, "Linux-x86_64-musl");
  assert.equal(guard.status, 7, guard.stderr);
});

test("Windows on ARM64 takes an x64 build where a pin has no ARM64 one, alike in Node and in the sh lines, whichever way its shell reads the machine", { skip: posix ? false : "an sh test" }, () => {
  assert.doesNotThrow(() => requireBuild({ tool: "pal", version: "1" }, "F* 1", Object.keys(fstarBuilds), "win32-arm64"));
  assert.throws(() => requireBuild({ tool: "pal", version: "1" }, "F* 1", ["linux-x64"], "win32-arm64"), ToolInstallStop);
  // pal-csharp's F* fetches its Z3 with a script that reads Git for Windows' sh as no Windows at all, so its Z3 has no
  // Windows build to take, on x64 or on ARM64.
  for (const here of ["win32-x64", "win32-arm64"]) assert.equal(buildHere(Object.keys(palcsFStar.z3Builds), here), undefined, here);
  // A pin with an ARM64 Windows build of its own keeps it apart.
  assert.deepEqual(patternsOf(["win32-arm64", "win32-x64"]).map(([platform]) => platform), ["win32-arm64", "win32-x64"]);
  // F*'s pin has an x64 Windows build alone: Git for Windows' x64 shell on ARM64 reads the machine as x86_64, its ARM64
  // shell as aarch64, and the step takes the x64 archive under each.
  for (const system of ["MINGW64_NT-10.0-26200-ARM64-x86_64", "MINGW64_NT-10.0-26200-aarch64", "MINGW64_NT-10.0-26100-x86_64"]) {
    const os = spawnSync("sh", ["-c", [`system='${system}'`, `case "$system" in`, ...fstarInstallCommand().argv.at(-1)!.split("\n").filter(line => /^ {2}\S.*\) os=/.test(line)), "  *) os=none ;;", "esac", 'printf "%s %s" "$os" "$a"'].join("\n")], { encoding: "utf8" });
    assert.equal(os.stdout, `windows ${fstarBuilds["win32-x64"]!.archive}`, `${system}: ${os.stderr}`);
  }
});

test("pdd-kit's own install of a tool that needs another stops before anything runs where that one has no build", () => {
  const tool = { tool: "widget", version: "1.0" };
  assert.doesNotThrow(() => requireBuild(tool, "F* 1", [platformOf()]));
  assert.throws(() => requireBuild(tool, "F* 1", ["plan9-mips"]), (error: unknown) => error instanceof ToolInstallStop
    && error.message === `widget 1.0 isn't installed: it needs F* 1, which has no build for this platform, ${platformOf()}, so nothing was installed. pdd-kit installs F* 1 on plan9-mips: check this unit on one of those platforms.`);
});

test("each verifier install command refuses musl or an unsupported architecture before download", { skip: posix ? false : "uses sh stand-ins" }, async t => {
  const project = temporary("pdd-kit-unsupported-");
  const cwd = process.cwd();
  t.after(() => process.chdir(cwd));
  process.chdir(project);
  if (!onMusl) t.mock.property(process, "arch", "mips");
  const here = platformOf();
  const tools = join(project, "tools");
  const log = join(project, "started");
  for (const program of ["gh", "curl", "wget", "npm"]) {
    writeFileSync(join(project, program), `#!/bin/sh\necho ${program} >> "${log}"\nexit 1\n`, { mode: 0o755 });
  }
  setVariables(t, { HOME: project, PATH: project, PDD_KIT_TOOLS_HOME: tools, NODE_OPTIONS: verifierCurl, PDD_TEST_CURL_LOG: log, ATOMIC_OFFLINE: undefined, PDD_KIT_PAL_HOME: undefined, PDD_KIT_PALCS_HOME: undefined });
  for (const { id } of registry) {
    let output = "";
    const write = (text: string) => { output += text; };
    const code = await runTool(id, "install", [], { out: write, err: write }, t.signal);
    assert.equal(code, 1, `${id}: ${output}`);
    assert.ok(output.includes(`has no build of it for this platform, ${here}`), `${id}: ${output}`);
    assert.match(output, /it installs it on .*linux-x64 with glibc/, id);
    assert.equal(existsSync(log) ? readFileSync(log, "utf8") : "", "", id);
    assert.equal(existsSync(tools), false, id);
  }
});

test("on musl the Verus account and the independent bootstrap commands report the unsupported platform", { skip: skipOffMusl }, () => {
  const here = platformOf();
  const fix = missingVerus({ env: { PATH: "" }, refused: [] }, verusRelease)!.fix;
  assert.equal(fix, `Verus ${verusRelease.version} has no build for this platform, ${here}, so pdd-kit can't install it here: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64. Check this crate on one of those platforms.`);
  for (const { bootstrap, stop } of families) {
    const ran = runAs(bootstrap, undefined);
    assert.equal(ran.status, 1, ran.stderr);
    assert.match(ran.stderr.trim(), new RegExp(`^${stop.split("MUSL")[0]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}Linux-`));
    assert.equal(ran.fetched, "");
  }
});

test("on a musl Linux with the network, the independent lsc bootstrap installs the pinned package", { skip: onMusl && process.env.PDD_KIT_MUSL_NETWORK === "1" ? false : "runs on a musl Linux with the network, PDD_KIT_MUSL_NETWORK=1, as CI's Alpine job runs it" }, async () => {
  const home = temporary("pdd-kit-musl-tools-");
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE, PI_OFFLINE: process.env.PI_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = home;
  // The tests run offline; this one downloads.
  delete process.env.ATOMIC_OFFLINE;
  delete process.env.PI_OFFLINE;
  try {
    const dir = await pinnedToolHome(lscTool, AbortSignal.timeout(10 * 60_000));
    assert.ok(await lscTool.installed(dir, AbortSignal.timeout(60_000)));
    const lsc = spawnSync(join(dir, "node_modules", ".bin", "lsc"), ["version"], { encoding: "utf8" });
    assert.equal(lsc.stdout.trim(), lscTool.version, lsc.stderr);
  } finally {
    for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    removeTestFolder(home);
  }
});

test("on a musl Linux without PDD Kit's native module, an install stops before it runs anything, and says how to build the module", { skip: onMusl && process.env.PDD_KIT_MUSL_NO_NATIVE === "1" ? false : "runs on a musl Linux with the native module removed, PDD_KIT_MUSL_NO_NATIVE=1, as CI's Alpine job runs it" }, async () => {
  const home = temporary("pdd-kit-musl-no-native-");
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE, PI_OFFLINE: process.env.PI_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = home;
  // Online, so the stop is the native module's and not the offline session's; CI gives the container no network.
  delete process.env.ATOMIC_OFFLINE;
  delete process.env.PI_OFFLINE;
  const tool = lscTool;
  try {
    await assert.rejects(pinnedToolHome(tool, AbortSignal.timeout(60_000)), (error: unknown) => {
      assert.ok(error instanceof ToolInstallStop);
      assert.ok(error.message.startsWith(`${tool.tool} ${tool.version} isn't installed: installs of a tool take turns through PDD Kit's native module, and this platform has no native module; build it with npm run build:native.`), error.message);
      return true;
    });
    assert.equal(existsSync(join(home, tool.tool)), false, "and it leaves nothing of the tool behind");
  } finally {
    for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    removeTestFolder(home);
  }
});
