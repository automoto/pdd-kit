import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { pinnedToolHome, platformOf, requireBuild, ToolInstallStop, type PinnedTool } from "../src/backends/install.ts";
import { lscTool } from "../src/backends/lemmascript/lsc.ts";
import { lemmascript } from "../src/backends/lemmascript/index.ts";
import { palTool, pulseC } from "../src/backends/pulse-c/index.ts";
import { fstarArchive, fstarBuilds, fstarChecksums, fstarInstallCommand } from "../src/backends/pulse-c/toolchain.ts";
import { palcsTool, pulseCsharp } from "../src/backends/pulse-csharp/index.ts";
import { palcsFStar } from "../src/backends/pulse-csharp/setup.ts";
import { rustupInstallLines } from "../src/backends/rustup.ts";
import { buildGuardLine, buildHere, patternsOf, systemLine, systemLineOf, systemProgramLine } from "../src/backends/system.ts";
import { apalacheTool, tlaToolsTool } from "../src/backends/tla/pins.ts";
import { verusTool } from "../src/backends/verus/bundle.ts";
import { verusInstallLines, missingVerus } from "../src/backends/verus/account.ts";
import { verus } from "../src/backends/verus/index.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { temporary } from "./support/hermetic.ts";
import { removeTestFolder } from "./support/test-folders.ts";
import type { Command } from "../src/backends/types.ts";

const linux = process.platform === "linux";
const onMusl = platformOf().endsWith("-musl");
const posix = process.platform !== "win32";
const skipOffMusl = onMusl ? false : "runs on a Linux whose C library is musl, as CI's Alpine job runs it";

/** The first install step of each family pdd-kit installs with sh, as CI and setup run it, with what it stops with on a musl Linux. */
const families: { family: string; ci: Command; setup: Command; stop: string }[] = [
  {
    family: "verus",
    ci: verus.ci.install[0]!.run,
    setup: verus.setup.install[0]!,
    stop: `Verus ${verusRelease.version} has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64`,
  },
  {
    // lsc, the first step, is an npm package that runs wherever Node does: the family stops at elan, which is for Lean alone.
    family: "lemmascript",
    ci: lemmascript.ci.install[1]!.run,
    setup: lemmascript.setup.install[1]!,
    stop: "Lean 4.34.0 has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on x86_64-unknown-linux-gnu, aarch64-unknown-linux-gnu, x86_64-apple-darwin, aarch64-apple-darwin, x86_64-pc-windows-msvc",
  },
  {
    family: "pulse-c",
    ci: pulseC.ci.install[0]!.run,
    setup: pulseC.setup.install[0]!,
    stop: "pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt) has no build for this machine (MUSL), so nothing was installed: pdd-kit installs it on linux-x64 with glibc",
  },
  {
    family: "pulse-csharp",
    ci: pulseCsharp.ci.install[0]!.run,
    setup: pulseCsharp.setup.install[0]!,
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

for (const { family, ci, setup, stop } of families) {
  test(`on a musl Linux, ${family}'s first install step stops before it downloads anything, naming the builds its pin has; on glibc it goes on to download`, { skip: posix ? false : "an sh test" }, () => {
    assert.deepEqual(setup, ci, "setup and CI run the same first step");
    for (const system of ["Linux-x86_64-musl", "Linux-aarch64-musl"]) {
      const musl = runAs(ci, system);
      assert.equal(musl.status, 1, musl.stderr);
      assert.equal(musl.stderr.trim(), stop.replace("MUSL", system));
      assert.equal(musl.fetched, "", "nothing was fetched");
    }
    // On glibc it goes on: it fetches what it installs, unless this machine has it already.
    const glibc = runAs(ci, "Linux-x86_64");
    assert.doesNotMatch(glibc.stderr, /has no build for this machine/);
    assert.ok(glibc.fetched !== "" || glibc.status === 0, glibc.stderr);
  });
}

test("pulse-c's first install step stops on Windows, where PAL's Clang 23 has no apt to come from, before it downloads anything, naming the machines pulse-c installs on", { skip: posix ? false : "an sh test" }, () => {
  for (const command of [pulseC.ci.install[0]!.run, pulseC.setup.install[0]!]) {
    for (const system of ["MINGW64_NT-10.0-26100-x86_64", "MINGW64_NT-10.0-26100-ARM64-x86_64"]) {
      const ran = runAs(command, system);
      assert.equal(ran.status, 1, ran.stderr);
      assert.equal(ran.stderr.trim(), `pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt) has no build for this machine (${system}), so nothing was installed: pdd-kit installs it on linux-x64 with glibc`);
      assert.equal(ran.fetched, "", `${system}: nothing was fetched`);
    }
  }
});

test("pulse-c's first install step decides on one platform: where the guard's lookup says Linux and PATH's uname says Windows, it fetches nothing", { skip: posix ? false : "an sh test" }, () => {
  for (const command of [pulseC.ci.install[0]!.run, pulseC.setup.install[0]!]) {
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
      // The guard's own lookup, the system's uname and ldd, says Linux with glibc; the uname PATH names says Windows.
      const script = command.argv.at(-1)!.replaceAll("system_program curl", "command -v curl").replaceAll(systemLine, "system='Linux-x86_64'");
      const ran = spawnSync("sh", ["-c", script], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: join(root, "home"), PDD_KIT_TOOLS_HOME: join(root, "tools") } });
      assert.equal(ran.status, 1, ran.stderr);
      assert.match(ran.stderr, /has no build for this machine \(MINGW64_NT-10\.0-26100-x86_64\), so nothing was installed: pdd-kit installs it on linux-x64 with glibc$/m);
      assert.equal(existsSync(log) ? readFileSync(log, "utf8") : "", "", "nothing was fetched");
    } finally {
      removeTestFolder(root);
    }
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

test("on a musl Linux, pdd-kit's own installs of Verus, PAL and pal-csharp stop before anything is downloaded, naming the platforms they have", { skip: skipOffMusl }, async () => {
  const here = platformOf();
  const home = temporary("pdd-kit-musl-tools-");
  const saved = process.env.PDD_KIT_TOOLS_HOME;
  process.env.PDD_KIT_TOOLS_HOME = home;
  try {
    await assert.rejects(pinnedToolHome(verusTool, AbortSignal.timeout(60_000)), (error: unknown) => error instanceof ToolInstallStop
      && error.message === `verus ${verusRelease.version} isn't installed, and pdd-kit has no build of it for this platform, ${here}: it installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64. Check this unit on one of those platforms.`);
    const stops: [PinnedTool, string][] = [
      [palTool, `pal ${palTool.version} isn't installed: it needs pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt), which has no build for this platform, ${here}, so nothing was installed. pdd-kit installs pulse-c's toolchain (F* 2026.10.25, and Clang 23 from apt) on linux-x64 with glibc: check this unit on one of those platforms.`],
      [palcsTool, `pal-csharp ${palcsTool.version} isn't installed: it needs pal-csharp's Z3 5.3.0, which has no build for this platform, ${here}, so nothing was installed. pdd-kit installs pal-csharp's Z3 5.3.0 on linux-x64 with glibc, linux-arm64 with glibc, darwin-x64, darwin-arm64: check this unit on one of those platforms.`],
    ];
    for (const [tool, message] of stops) assert.throws(() => tool.install(home), (error: unknown) => error instanceof ToolInstallStop && error.message === message);
    const fix = missingVerus({ env: { PATH: "" }, problems: [] }, verusRelease)!.fix;
    assert.equal(fix, `Verus ${verusRelease.version} has no build for this platform, ${here}, so pdd-kit can't install it here: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64. Check this crate on one of those platforms.`);
    // And each family's first step, as it is, with nothing in it standing in for the machine.
    for (const { ci, stop } of families) {
      const ran = runAs(ci, undefined);
      assert.equal(ran.status, 1, ran.stderr);
      assert.match(ran.stderr.trim(), new RegExp(`^${stop.split("MUSL")[0]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}Linux-`));
      assert.equal(ran.fetched, "");
    }
  } finally {
    if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME;
    else process.env.PDD_KIT_TOOLS_HOME = saved;
    removeTestFolder(home);
  }
});

test("on a musl Linux with the network, lsc and the TLA+ tools install with pdd-kit's own installs as anywhere", { skip: onMusl && process.env.PDD_KIT_MUSL_NETWORK === "1" ? false : "runs on a musl Linux with the network, PDD_KIT_MUSL_NETWORK=1, as CI's Alpine job runs it" }, async () => {
  const home = temporary("pdd-kit-musl-tools-");
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE, PI_OFFLINE: process.env.PI_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = home;
  // The tests run offline; this one downloads.
  delete process.env.ATOMIC_OFFLINE;
  delete process.env.PI_OFFLINE;
  try {
    for (const tool of [lscTool, tlaToolsTool(), apalacheTool()]) {
      const dir = await pinnedToolHome(tool, AbortSignal.timeout(10 * 60_000));
      assert.ok(await tool.installed(dir, AbortSignal.timeout(60_000)), `${tool.tool} ${tool.version} is installed in ${dir}`);
    }
    const lsc = spawnSync(join(home, lscTool.tool, lscTool.version, "node_modules", ".bin", "lsc"), ["version"], { encoding: "utf8" });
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
  const tool = tlaToolsTool();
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
