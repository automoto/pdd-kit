import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { verusBundleName } from "../src/backends/verus/account.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { pddKitBinDirectory } from "../src/session.ts";

const pddKit = fileURLToPath(new URL("../bin/pdd-kit.mjs", import.meta.url));
const posix = process.platform === "win32" ? "the sh lines run in a POSIX shell" : false;
/** The suffix the bundle's programs have on this platform, as the Verus tools look them up. */
const exe = process.platform === "win32" ? ".exe" : "";

/** A scratch home, tools folder and project for one test; the tools folder's name has a space and a quote in it. */
function scratch(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "pdd-kit-tool-env-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "home");
  const tools = join(root, "Ada's tools");
  const project = join(root, "project");
  for (const folder of [home, tools, project]) mkdirSync(folder, { recursive: true });
  return { root, home, tools, project };
}

/** The pinned Verus release bundle, as pdd-setup installs it into the tools folder. */
function installPinnedVerus(tools: string): string {
  const folder = join(tools, "verus", verusRelease.version, ".verus", `verus-${verusBundleName()}`);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit: verusRelease.commit } }));
  for (const program of ["verus", "cargo-verus", "z3"]) writeFileSync(join(folder, `${program}${exe}`), "#!/bin/sh\n", { mode: 0o755 });
  return folder;
}

function toolEnv(args: string[], { home, tools, project }: ReturnType<typeof scratch>, extra: NodeJS.ProcessEnv = {}) {
  const env = { PATH: dirname(process.execPath) + delimiter + "/usr/bin" + delimiter + "/bin", HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: tools, ...extra };
  const result = spawnSync(process.execPath, [pddKit, "tool", "env", ...args], { cwd: project, env, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** What a POSIX shell has in PATH and VERUS_Z3_PATH after it runs `lines`. */
function sourced(lines: string, path: string): { PATH: string; VERUS_Z3_PATH: string } {
  const script = `${lines}printf '%s\\n%s' "$PATH" "\${VERUS_Z3_PATH-unset}"`;
  const result = spawnSync("/bin/sh", ["-c", script], { env: { PATH: path }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const [PATH = "", VERUS_Z3_PATH = ""] = result.stdout.split("\n");
  return { PATH, VERUS_Z3_PATH };
}

test("the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote", { skip: posix }, t => {
  const folders = scratch(t);
  const verus = installPinnedVerus(folders.tools);
  const { code, stdout, stderr } = toolEnv([], folders);
  assert.equal(code, 0, stderr);
  assert.equal(stderr, "");
  const shell = sourced(stdout, "/usr/bin:/bin");
  assert.deepEqual(shell.PATH.split(":"), [verus, pddKitBinDirectory, "/usr/bin", "/bin"]);
  assert.equal(shell.VERUS_Z3_PATH, join(verus, `z3${exe}`));
});

test("without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs", { skip: posix }, t => {
  const folders = scratch(t);
  const bare = toolEnv(["--shell", "sh"], folders);
  assert.equal(bare.code, 0, bare.stderr);
  assert.equal(bare.stdout, `export PATH='${pddKitBinDirectory.replaceAll("'", "'\\''")}':"$PATH"\n`);
  installPinnedVerus(folders.tools);
  const named = toolEnv([], folders, { VERUS_Z3_PATH: "/opt/z3/bin/z3" });
  assert.doesNotMatch(named.stdout, /VERUS_Z3_PATH/);
});

test("the PowerShell lines assign $env:PATH and $env:VERUS_Z3_PATH, doubling a quote inside a folder's name", t => {
  const folders = scratch(t);
  const verus = installPinnedVerus(folders.tools);
  const { code, stdout } = toolEnv(["--shell", "powershell"], folders);
  assert.equal(code, 0);
  const quoted = (path: string) => `'${path.replaceAll("'", "''")}'`;
  assert.equal(stdout, [
    `$env:PATH = ${quoted(verus)} + [IO.Path]::PathSeparator + ${quoted(pddKitBinDirectory)} + [IO.Path]::PathSeparator + $env:PATH`,
    `$env:VERUS_Z3_PATH = ${quoted(join(verus, `z3${exe}`))}`,
    "",
  ].join("\n"));
  assert.match(stdout, /Ada''s tools/);
});

/** Whether PowerShell (`pwsh`) runs here, as it does on GitHub's Linux, macOS and Windows runners. */
const pwsh = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", "exit 0"]).status === 0 ? false : "PowerShell (pwsh) isn't on PATH";

// PowerShell reads ‘ ’ ‚ ‛ as single quotes too, so a folder named O’Neil ended the quoted path early, and the lines
// failed in PowerShell.
test("PowerShell runs the lines to the same PATH and VERUS_Z3_PATH whatever quotes a folder's name holds", { skip: pwsh }, t => {
  const folders = scratch(t);
  const tools = join(folders.root, "O\u2019Neil\u2018s \u201Atools\u201B and Ada's");
  const verus = installPinnedVerus(tools);
  const { code, stdout, stderr } = toolEnv(["--shell", "powershell"], { ...folders, tools });
  assert.equal(code, 0, stderr);
  const script = `$ErrorActionPreference = 'Stop'\n$env:PATH = '/usr/bin'\n${stdout}[Console]::Out.Write($env:PATH + "\`n" + $env:VERUS_Z3_PATH)`;
  const result = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const [path = "", z3 = ""] = result.stdout.split("\n");
  assert.deepEqual(path.split(delimiter), [verus, pddKitBinDirectory, "/usr/bin"]);
  assert.equal(z3, join(verus, `z3${exe}`));
});

test("a call it can't read still exits 0, for a session hook, with a note on stderr and nothing on stdout", t => {
  const folders = scratch(t);
  for (const args of [["--shell", "fish"], ["--shell"], ["extra"], ["--color"]]) {
    const { code, stdout, stderr } = toolEnv(args, folders);
    assert.equal(code, 0, args.join(" "));
    assert.equal(stdout, "", args.join(" "));
    assert.match(stderr, /pdd-kit tool env/, args.join(" "));
  }
});
