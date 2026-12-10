import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { platformName } from "../packages/core/src/backends/verus/platform-rules.ts";
import { PLATFORMS as NAPI_PLATFORMS, platformName as napiName } from "../packages/natives/binding.mjs";
import { temporary } from "../packages/core/test/support/hermetic.ts";

// The installers and the native module's loader each name this machine's platform their own way. These check them against
// the proved platform rule, platformName, for every build the release workflow makes: the installers ask for the archive
// the rule names, and the loader loads the module built into that archive.

const repo = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(join(repo, path), "utf8");
const scratch = temporary("pdd-kit-platform-conformance-");
after(() => rmSync(scratch, { recursive: true, force: true }));

type Build = { platform: string; napi: string; target: string; os: string; arch: string; musl: boolean };

/** The release workflow's builds: the archive's platform, napi-rs's name for its module, and the Rust target it is built for. */
const builds: Build[] = [...read(".github/workflows/release.yml").matchAll(/- platform: (\S+)\n\s+napi: (\S+)\n\s+target: (\S+)\n/g)].map(([, platform, napi, target]) => {
  // The machine a build is for, read from its Rust target alone.
  const [cpu, , system, abi] = target!.split("-");
  const os = system === "linux" ? "linux" : system === "darwin" ? "darwin" : system === "windows" ? "win32" : `unknown ${system}`;
  const arch = cpu === "x86_64" ? "x64" : cpu === "aarch64" ? "arm64" : `unknown ${cpu}`;
  return { platform: platform!, napi: napi!, target: target!, os, arch, musl: abi === "musl" };
});

test("the release workflow builds the eight platforms PDD Kit supports, each for the machine its Rust target names", () => {
  assert.deepEqual(builds.map(build => build.platform).sort(), ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-arm64-musl", "linux-x64", "linux-x64-musl", "win32-arm64", "win32-x64"]);
  for (const build of builds) assert.doesNotMatch(`${build.os} ${build.arch}`, /unknown/, build.target);
});

test("each release archive is named for its machine by the proved platform rule", () => {
  for (const build of builds) assert.equal(platformName(build.os, build.arch, build.musl), build.platform, build.target);
});

test("each installer names exactly the release platforms in what it tells a machine with none", () => {
  const released = builds.map(build => build.platform).sort();
  for (const [file, line] of [["scripts/install.sh", /^readonly PLATFORMS="(.+)"$/m], ["scripts/install.ps1", /^\$Platforms = '(.+)'$/m]] as const) {
    const sentence = line.exec(read(file))?.[1];
    assert.ok(sentence, `${file} names no platforms`);
    assert.deepEqual(sentence.split(/, | and /).sort(), released, file);
  }
});

/** The text of the shell function or PowerShell function that starts at the line `head`, to its closing brace. */
function functionText(source: string, head: string) {
  const start = source.indexOf(`\n${head}\n`);
  assert.ok(start >= 0, `no ${head}`);
  const end = source.indexOf("\n}\n", start);
  return source.slice(start + 1, end + 3);
}

/** The machines the installers see: each system and C library, and the processors a node may say it runs on. */
const systems = [
  { uname: "Linux", os: "linux", musl: false, ldd: "ldd (GNU libc) 2.39" },
  { uname: "Linux", os: "linux", musl: true, ldd: "musl libc (x86_64)" },
  { uname: "Darwin", os: "darwin", musl: false, ldd: "" },
  { uname: "FreeBSD", os: "freebsd", musl: false, ldd: "" },
];
const processors = ["x64", "arm64", "ia32", "riscv64"];
const released = new Set(builds.map(build => build.platform));

test("install.sh picks, for every system and node processor, the release the proved platform rule names, and none for a machine no release is built for", { skip: process.platform === "win32" ? "install.sh runs on macOS and Linux" : false }, () => {
  const platformNameSh = functionText(read("scripts/install.sh"), "platform_name() {");
  for (const system of systems) {
    for (const arch of processors) {
      // musl's ldd prints its version on stderr and exits 1, as Alpine's does.
      const fakes = `uname() { [ "$1" = -s ] && echo ${system.uname}; }\nldd() { ${system.musl ? `echo "${system.ldd}" >&2; return 1` : `echo "${system.ldd}"`}; }\n`;
      const run = spawnSync("bash", ["--norc", "--noprofile", "-c", `${fakes}${platformNameSh}\nplatform_name ${arch}`], { encoding: "utf8" });
      assert.equal(run.status, 0, run.stderr);
      const proved = platformName(system.os, arch, system.musl);
      assert.equal(run.stdout.trim(), released.has(proved) ? proved : "", JSON.stringify({ system: system.uname, musl: system.musl, arch }));
    }
  }
});

/** A PowerShell to run install.ps1's functions in: Windows PowerShell on Windows, else PowerShell 7 when it is installed. */
const powershell = ["powershell.exe", "pwsh"].find(program => spawnSync(program, ["-NoProfile", "-Command", "exit 0"]).status === 0);

test("install.ps1 picks, for every node.exe processor, the release the proved platform rule names, and none for one no release is built for", { skip: powershell ? false : "no PowerShell here" }, () => {
  const getPlatformName = functionText(read("scripts/install.ps1"), "function Get-PlatformName([string] $Arch) {");
  for (const arch of processors) {
    const run = spawnSync(powershell!, ["-NoProfile", "-Command", `${getPlatformName}\n$name = Get-PlatformName '${arch}'\nif ($null -eq $name) { 'none' } else { $name }`], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const proved = platformName("win32", arch, false);
    assert.equal(run.stdout.trim(), released.has(proved) ? proved : "none", arch);
  }
});

test("binding.mjs names each release build's machine as the release workflow names that build's module, and knows every one", () => {
  for (const build of builds) assert.equal(napiName({ platform: build.os as NodeJS.Platform, arch: build.arch, musl: build.musl }), build.napi, build.target);
  assert.deepEqual([...NAPI_PLATFORMS].sort(), builds.map(build => build.napi).sort());
});

/**
 * A preload that makes the loader see the machine of $FAKE_PLATFORM, $FAKE_ARCH and $FAKE_LDD (what /usr/bin/ldd holds),
 * and records each native module it asks for in $REQUESTS, refusing all of them, so none is ever loaded.
 */
const preload = join(scratch, "machine.cjs");
writeFileSync(
  preload,
  `const Module = require("node:module");
const fs = require("node:fs");
const requests = [];
Object.defineProperty(process, "platform", { value: process.env.FAKE_PLATFORM });
Object.defineProperty(process, "arch", { value: process.env.FAKE_ARCH });
const readFileSync = fs.readFileSync;
fs.readFileSync = function (path, ...rest) {
  if (path === "/usr/bin/ldd") return process.env.FAKE_LDD;
  return readFileSync.call(this, path, ...rest);
};
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (/pdd-kit-natives/.test(request)) {
    requests.push(request);
    throw Object.assign(new Error("Cannot find module " + request), { code: "MODULE_NOT_FOUND" });
  }
  return resolve.call(this, request, ...rest);
};
process.on("exit", () => fs.writeFileSync(process.env.REQUESTS, JSON.stringify(requests)));
`,
);

test("the native module's loader, on each release build's machine, loads the module built into that release, and no other release's", () => {
  const loader = pathToFileURL(join(repo, "packages", "natives", "index.js")).href;
  const modules = new Set(builds.map(build => `./pdd-kit-natives.${build.napi}.node`));
  for (const build of builds) {
    const requests = join(scratch, `${build.platform}.json`);
    const env = {
      PATH: process.env.PATH,
      FAKE_PLATFORM: build.os,
      FAKE_ARCH: build.arch,
      FAKE_LDD: build.musl ? "musl libc (x86_64)" : "ldd (GNU libc) 2.39",
      REQUESTS: requests,
    };
    const run = spawnSync(process.execPath, ["--require", preload, "--input-type=module", "-e", `await import(${JSON.stringify(loader)}).catch(() => {});`], { env, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const asked = JSON.parse(readFileSync(requests, "utf8")) as string[];
    assert.deepEqual(asked.filter(request => modules.has(request)), [`./pdd-kit-natives.${build.napi}.node`], `${build.target}: ${asked.join(", ")}`);
    assert.ok(asked.includes(`@githubnext/pdd-kit-natives-${build.napi}`), `${build.target}: ${asked.join(", ")}`);
  }
});
