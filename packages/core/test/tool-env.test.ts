import { temporary } from "./support/hermetic.ts";
import { fakeLscPackage } from "./support/lemmascript-project.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, delimiter, dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { lscPin } from "../src/backends/lemmascript/pins.ts";
import { verusBundleName } from "../src/backends/verus/account.ts";
import { verusRelease, verusRust } from "../src/backends/verus/release.ts";
import { verusToolchain } from "../src/backends/verus/bundle.ts";
import { platformOf } from "../src/backends/install.ts";
import { fullPath, pddKitBinDirectory, pinnedLsc, pinnedLscDirectory, sessionEnvironment } from "../src/session.ts";

const pddKit = fileURLToPath(new URL("../bin/pdd-kit.mjs", import.meta.url));
const posix = process.platform === "win32" ? "the sh lines run in a POSIX shell" : false;
/** The suffix the bundle's programs have on this platform, as the Verus tools look them up. */
const exe = process.platform === "win32" ? ".exe" : "";

/** A scratch home, tools folder and project for one test; the tools folder's name has a space and a quote in it. */
function scratch(t: TestContext) {
  const root = temporary("pdd-kit-tool-env-");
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

test("a new session finds Verus's archived Rust when needed, but never replaces host Rust or takes a project toolchain", async t => {
  const { project, tools, home } = scratch(t);
  const verus = installPinnedVerus(tools);
  const rust = join(tools, "rust", verusRust.version);
  const chain = join(rust, "rustup", "toolchains", verusToolchain);
  for (const dir of [rust, chain]) {
    mkdirSync(join(dir, "bin"), { recursive: true });
    for (const name of ["rustup", "cargo", "rustc", "rustdoc"]) writeFileSync(join(dir, "bin", `${name}${exe}`), "", { mode: 0o755 });
  }
  for (const name of ["core", "std"]) {
    const src = join(chain, "lib", "rustlib", "src", "rust", "library", name, "src");
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, "lib.rs"), "");
  }
  writeFileSync(join(rust, "pdd-kit-build.json"), JSON.stringify({ tool: "rust", version: verusRust.version, platform: platformOf() }));
  const session = (path = "", folder = tools) => sessionEnvironment({ cwd: project, home, env: { PATH: path, PDD_KIT_TOOLS_HOME: folder } });
  const fresh = await session();
  assert.deepEqual(fresh.pathPrepend.slice(0, 2), [verus, join(rust, "bin")]);
  assert.equal(fresh.env.RUSTUP_HOME, join(rust, "rustup"));
  assert.equal(fresh.env.RUSTUP_TOOLCHAIN, verusToolchain);
  assert.equal(fresh.env.RUSTUP_AUTO_INSTALL, "0");
  writeFileSync(join(home, `cargo${exe}`), "", { mode: 0o755 });
  const host = await session(home);
  assert.ok(!host.pathPrepend.includes(join(rust, "bin")));
  assert.equal(host.env.RUSTUP_HOME, undefined);
  const inside = join(project, "tools");
  renameSync(tools, inside);
  const untrusted = await session("", inside);
  assert.deepEqual(untrusted.pathPrepend, [pddKitBinDirectory]);
  assert.equal(untrusted.env.RUSTUP_HOME, undefined);
});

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


/** A stand-in for the pinned lsc that prints its arguments as JSON and exits 3 when one is `fail`. */
const echoLsc = "console.log(JSON.stringify(process.argv.slice(2))); process.exitCode = process.argv.includes(\"fail\") ? 3 : 0;";

/** The PATH folders and PDD_KIT_LSC_HOME a POSIX shell has after it runs `lines`. */
function sourcedLsc(lines: string): { PATH: string[]; lscHome: string } {
  const result = spawnSync("/bin/sh", ["-c", `${lines}printf '%s\\n%s' "$PATH" "\${PDD_KIT_LSC_HOME-unset}"`], { env: { PATH: "/usr/bin:/bin" }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const [PATH = "", lscHome = ""] = result.stdout.split("\n");
  return { PATH: PATH.split(":"), lscHome };
}

/** Runs `command` in sh after `lines`, as an agent's shell does, with node, /usr/bin and /bin after them on PATH. */
function inSession(lines: string, command: string, env: NodeJS.ProcessEnv, cwd: string) {
  const result = spawnSync("/bin/sh", ["-c", `${lines}${command}`], { cwd, env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, ...env }, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("tool env puts PDD Kit's lsc launcher on PATH, never the install's node_modules/.bin, and names the lemmascript folder it checked in PDD_KIT_LSC_HOME; a bare lsc then runs the pinned entry with each argument as given and its exit code", { skip: posix }, async t => {
  const folders = scratch(t);
  // No lemmascript in the tools folder: nothing about it, as for a person who doesn't use LemmaScript.
  const none = toolEnv([], folders);
  assert.equal(none.code, 0, none.stderr);
  assert.equal(none.stderr, "");
  assert.deepEqual(sourcedLsc(none.stdout), { PATH: [pddKitBinDirectory, "/usr/bin", "/bin"], lscHome: "unset" });
  await fakeLscPackage(folders.tools, echoLsc);
  const taken = toolEnv([], folders);
  assert.equal(taken.code, 0, taken.stderr);
  assert.equal(taken.stderr, "");
  assert.deepEqual(sourcedLsc(taken.stdout), { PATH: [pinnedLscDirectory, pddKitBinDirectory, "/usr/bin", "/bin"], lscHome: realpathSync.native(join(folders.tools, "lemmascript", lscPin.version)) });
  const env = { HOME: folders.home, PDD_KIT_TOOLS_HOME: folders.tools };
  const ran = inSession(taken.stdout, `lsc gen 'a b' 'c"d' ''`, env, folders.project);
  assert.deepEqual([ran.code, ran.stdout, ran.stderr], [0, `${JSON.stringify(["gen", "a b", 'c"d', ""])}\n`, ""]);
  assert.equal(inSession(taken.stdout, "lsc fail", env, folders.project).code, 3);
});

test("tool env leaves lsc off PATH, sets no PDD_KIT_LSC_HOME and says why in one line on stderr, for a relative PDD_KIT_TOOLS_HOME, another version, a lemmascript folder that links out of the tools folder, and a tools folder inside the session's folder or the Git checkout of a folder below it", { skip: posix }, async t => {
  const refusals: [string, (folders: ReturnType<typeof scratch>) => Promise<{ folders: ReturnType<typeof scratch>; extra?: NodeJS.ProcessEnv }>, RegExp][] = [
    ["a relative PDD_KIT_TOOLS_HOME", async folders => {
      await fakeLscPackage(folders.tools, echoLsc);
      return { folders, extra: { PDD_KIT_TOOLS_HOME: relative(folders.project, folders.tools) } };
    }, /^PDD_KIT_TOOLS_HOME is \.\.\/Ada's tools, not a full path/],
    ["another version", async folders => {
      await fakeLscPackage(folders.tools, echoLsc);
      writeFileSync(join(folders.tools, "lemmascript", lscPin.version, "node_modules", "lemmascript", "package.json"), JSON.stringify({ name: "lemmascript", version: "0.0.1", bin: { lsc: "tools/dist/lsc.js" } }));
      return { folders };
    }, /^lemmascript \S+ isn't installed as PDD Kit installs it in .*Install it there with the command PDD Kit's LemmaScript knowledge prints$/],
    ["a lemmascript folder that links out of the tools folder", async folders => {
      const elsewhere = join(folders.root, "elsewhere");
      await fakeLscPackage(elsewhere, echoLsc);
      mkdirSync(join(folders.tools, "lemmascript"));
      symlinkSync(join(elsewhere, "lemmascript", lscPin.version), join(folders.tools, "lemmascript", lscPin.version));
      return { folders };
    }, /^\S*Ada's tools\/lemmascript\/\S+ is a link in the tools folder's own path, and lsc is run through no link there/],
    ["a lemmascript folder that links to another folder inside the tools folder", async folders => {
      const stage = join(folders.root, "stage");
      await fakeLscPackage(stage, echoLsc);
      mkdirSync(join(folders.tools, "lemmascript"));
      renameSync(join(stage, "lemmascript", lscPin.version), join(folders.tools, "lemmascript", "other"));
      symlinkSync("other", join(folders.tools, "lemmascript", lscPin.version));
      return { folders };
    }, /is a link in the tools folder's own path/],
    ["a tools folder reached through a link inside the session's folder, which leads out of it", async folders => {
      const outside = join(folders.root, "outside");
      await fakeLscPackage(join(outside, "tools"), echoLsc);
      symlinkSync(outside, join(folders.project, "via"));
      return { folders, extra: { PDD_KIT_TOOLS_HOME: join(folders.project, "via", "tools") } };
    }, /project\/via is a link, inside .*project, the folder lsc would run in, and lsc is run through no link there/],
    ["a tools folder inside the session's folder", async folders => {
      const tools = join(folders.project, "tools");
      await fakeLscPackage(tools, echoLsc);
      return { folders: { ...folders, tools } };
    }, /is inside .*project, the folder lsc would run in, and no file there runs as lsc\. Set PDD_KIT_TOOLS_HOME to a full path outside it$/],
    ["a tools folder inside the Git checkout of a folder below it", async folders => {
      const tools = join(folders.project, "tools");
      await fakeLscPackage(tools, echoLsc);
      mkdirSync(join(folders.project, ".git"));
      const below = join(folders.project, "src", "deeper");
      mkdirSync(below, { recursive: true });
      return { folders: { ...folders, tools, project: below } };
    }, /is inside .*project, the Git checkout of the folder lsc would run in/],
  ];
  for (const [name, arrange, why] of refusals) {
    const { folders, extra } = await arrange(scratch(t));
    const refused = toolEnv([], folders, extra);
    assert.equal(refused.code, 0, name);
    assert.deepEqual(sourcedLsc(refused.stdout), { PATH: [pddKitBinDirectory, "/usr/bin", "/bin"], lscHome: "unset" }, name);
    const lines = refused.stderr.split("\n").filter(Boolean);
    assert.equal(lines.length, 1, `${name}: ${refused.stderr}`);
    assert.ok(lines[0]!.startsWith("pdd-kit tool env leaves lsc off PATH: "), `${name}: ${lines[0]}`);
    assert.match(lines[0]!.slice("pdd-kit tool env leaves lsc off PATH: ".length), why, name);
  }
});

/** Runs git with `args` in `cwd`, as a test sets a checkout up. */
function git(cwd: string, ...args: string[]) {
  const ran = spawnSync("git", args, { cwd, encoding: "utf8", env: { PATH: "/usr/bin:/bin", HOME: cwd } });
  assert.equal(ran.status, 0, ran.stderr);
}

test("a session folder or Git checkout that holds the home folder, such as a dotfiles checkout of ~, is checked for what it supplies, never skipped: a tools folder it tracks no file in keeps lsc, and one it tracks a file in, or that is a link, gets none", { skip: posix }, async t => {
  const arrange = async (track: boolean, link: boolean) => {
    const folders = scratch(t);
    const tools = join(folders.home, ".pdd-kit", "tools");
    if (link) {
      await fakeLscPackage(join(folders.home, "real tools"), echoLsc);
      mkdirSync(join(folders.home, ".pdd-kit"));
      symlinkSync(join(folders.home, "real tools"), tools);
    } else await fakeLscPackage(tools, echoLsc);
    git(folders.home, "init", "-q");
    if (track) git(folders.home, "add", "-f", join(".pdd-kit", "tools", "lemmascript", lscPin.version, "node_modules", "lemmascript", "package.json"));
    const work = join(folders.home, "work");
    mkdirSync(work);
    return { folders, work };
  };
  // A checkout of ~ that tracks nothing in the tools folder: a session in ~ itself, and one in a plain folder below it, whose checkout is ~.
  const clean = await arrange(false, false);
  for (const cwd of [clean.folders.home, clean.work]) {
    const taken = toolEnv([], { ...clean.folders, project: cwd }, { PDD_KIT_TOOLS_HOME: "" });
    assert.equal(taken.stderr, "", cwd);
    assert.deepEqual(sourcedLsc(taken.stdout).PATH, [pinnedLscDirectory, pddKitBinDirectory, "/usr/bin", "/bin"], cwd);
  }
  // A git in a folder of PATH inside the checkout would answer for it: this one says it tracks nothing.
  const plantGit = (home: string) => {
    mkdirSync(join(home, "bin"));
    writeFileSync(join(home, "bin", "git"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    return `${join(home, "bin")}:${dirname(process.execPath)}:/usr/bin:/bin`;
  };
  const refusals: [boolean, boolean, string, RegExp, ((home: string) => NodeJS.ProcessEnv)?][] = [
    [true, false, "work", /tracks files in the tools folder .*, and no file a repository supplies runs as lsc$/],
    [true, false, "home", /tracks files in the tools folder /],
    [false, true, "home", /\/\.pdd-kit\/tools is a link, inside \S*home, the folder lsc would run in/],
    [true, false, "work", /tracks files in the tools folder /, home => ({ PATH: plantGit(home) })],
    [true, false, "work", /^no folder of PATH outside .* holds a git/, home => ({ PATH: `${plantGit(home)}`.split(":")[0]! })],
  ];
  for (const [track, link, where, why, extra] of refusals) {
    const { folders, work } = await arrange(track, link);
    const refused = toolEnv([], { ...folders, project: where === "work" ? work : folders.home }, { PDD_KIT_TOOLS_HOME: "", ...extra?.(folders.home) });
    assert.deepEqual(sourcedLsc(refused.stdout).PATH, [pddKitBinDirectory, "/usr/bin", "/bin"], `${where}: ${refused.stderr}`);
    const lines = refused.stderr.split("\n").filter(Boolean);
    assert.equal(lines.length, 1, refused.stderr);
    assert.match(lines[0]!.replace("pdd-kit tool env leaves lsc off PATH: ", ""), why);
  }
});

test("a link the home folder's checkout holds on the way to the tools folder is never followed, even when it leads out of the home folder", { skip: posix }, async t => {
  const folders = scratch(t);
  const elsewhere = join(folders.root, "elsewhere");
  await fakeLscPackage(join(elsewhere, "tools"), echoLsc);
  symlinkSync(elsewhere, join(folders.home, ".pdd-kit"));
  git(folders.home, "init", "-q");
  const refused = toolEnv([], { ...folders, project: folders.home }, { PDD_KIT_TOOLS_HOME: "" });
  assert.deepEqual(sourcedLsc(refused.stdout).PATH, [pddKitBinDirectory, "/usr/bin", "/bin"], refused.stderr);
  assert.match(refused.stderr, /^pdd-kit tool env leaves lsc off PATH: \S*home\/\.pdd-kit is a link, inside \S*home, the folder lsc would run in, and lsc is run through no link there/);
});

/** Why a test that needs the temporary folder's volume to ignore case skips, as macOS's does by default, or false. */
const caseBlind = (() => {
  const probe = temporary("pdd-kit-case-");
  try {
    writeFileSync(join(probe, "probe"), "");
    return existsSync(join(probe, "PROBE")) ? false : "the temporary folder's volume tells case apart";
  } finally {
    rmSync(probe, { recursive: true, force: true });
  }
})();

test("on a volume that ignores case, a link inside the session's folder is never followed, even when the tools path spells that folder in another case", { skip: posix || caseBlind }, async t => {
  const folders = scratch(t);
  const outside = join(folders.root, "outside");
  await fakeLscPackage(join(outside, "tools"), echoLsc);
  symlinkSync(outside, join(folders.project, "via"));
  const respelled = join(dirname(folders.project), basename(folders.project).toUpperCase(), "via", "tools");
  const refused = toolEnv([], folders, { PDD_KIT_TOOLS_HOME: respelled });
  assert.deepEqual(sourcedLsc(refused.stdout).PATH, [pddKitBinDirectory, "/usr/bin", "/bin"], refused.stderr);
  assert.match(refused.stderr, /^pdd-kit tool env leaves lsc off PATH: \S*project\/via is a link, inside \S*project, the folder lsc would run in/);
});

test("a full path names its drive or share on Windows, never a rooted path with no drive or one relative to a drive's folder, and starts with / elsewhere", () => {
  const cases: [string, NodeJS.Platform, boolean][] = [
    ["C:\\tools", "win32", true], ["c:/tools", "win32", true], ["\\\\server\\share\\tools", "win32", true],
    ["\\tools", "win32", false], ["/tools", "win32", false], ["C:tools", "win32", false], ["tools", "win32", false], ["\\\\server", "win32", false],
    ["/home/ada/tools", "linux", true], ["tools", "linux", false], ["./tools", "darwin", false],
  ];
  assert.deepEqual(cases.map(([path, platform]) => [path, platform, fullPath(path, platform)]), cases);
});

test("the launcher runs only the lemmascript folder tool env checked: after that folder is swapped for a link to another install, it runs neither", { skip: posix }, async t => {
  const folders = scratch(t);
  await fakeLscPackage(folders.tools, `console.log("checked");`);
  const stage = join(folders.root, "stage");
  await fakeLscPackage(stage, `console.log("swapped");`);
  const versions = join(folders.tools, "lemmascript");
  renameSync(join(stage, "lemmascript", lscPin.version), join(versions, "swapped"));
  const lines = toolEnv([], folders).stdout;
  assert.equal(sourcedLsc(lines).lscHome, realpathSync.native(join(versions, lscPin.version)));
  const env = { HOME: folders.home, PDD_KIT_TOOLS_HOME: folders.tools };
  assert.equal(inSession(lines, "lsc", env, folders.project).stdout, "checked\n");
  renameSync(join(versions, lscPin.version), join(versions, "checked"));
  symlinkSync("swapped", join(versions, lscPin.version));
  const ran = inSession(lines, "lsc", env, folders.project);
  assert.deepEqual([ran.code, ran.stdout], [1, ""]);
  assert.match(ran.stderr, /^lsc: PDD Kit runs no lsc here: .*\/lemmascript\/\S+ is a link in the tools folder's own path, and lsc is run through no link there\./);
});

test("PDD Kit's lsc runs no lsc, and exits 1 with one line on stderr, in a shell that never loaded tool env's lines, after the tools folder changed, after the install broke, or with a relative PDD_KIT_TOOLS_HOME", { skip: posix }, async t => {
  const folders = scratch(t);
  await fakeLscPackage(folders.tools, echoLsc);
  const lines = toolEnv([], folders).stdout;
  const other = join(folders.root, "other tools");
  await fakeLscPackage(other, echoLsc);
  const env = { HOME: folders.home, PDD_KIT_TOOLS_HOME: folders.tools };
  const cases: [string, string, NodeJS.ProcessEnv, RegExp][] = [
    ["no tool env lines", `PATH='${pinnedLscDirectory}':"$PATH"; lsc version`, env, /PDD_KIT_LSC_HOME isn't set/],
    ["another tools folder", `${lines}lsc version`, { ...env, PDD_KIT_TOOLS_HOME: other }, /this session's lsc is the one in .*, but the tools folder now leads to .*other tools/],
    ["a relative PDD_KIT_TOOLS_HOME", `${lines}lsc version`, { ...env, PDD_KIT_TOOLS_HOME: relative(folders.project, folders.tools) }, /not a full path/],
  ];
  for (const [name, command, caseEnv, why] of cases) {
    const ran = inSession("", command, caseEnv, folders.project);
    assert.equal(ran.code, 1, `${name}: ${ran.stdout}${ran.stderr}`);
    assert.equal(ran.stdout, "", name);
    assert.equal(ran.stderr.split("\n").filter(Boolean).length, 1, `${name}: ${ran.stderr}`);
    assert.match(ran.stderr, /^lsc: PDD Kit runs no lsc here: /, name);
    assert.match(ran.stderr, why, name);
  }
  writeFileSync(join(folders.tools, "lemmascript", lscPin.version, "node_modules", "lemmascript", "package.json"), JSON.stringify({ name: "lemmascript", version: "0.0.1", bin: { lsc: "tools/dist/lsc.js" } }));
  const broken = inSession(lines, "lsc version", env, folders.project);
  assert.deepEqual([broken.code, broken.stdout], [1, ""]);
  assert.match(broken.stderr, /^lsc: PDD Kit runs no lsc here: lemmascript \S+ isn't installed as PDD Kit installs it in /);
});

test("the launcher folder a session puts on PATH holds PDD Kit's lsc launchers and nothing else", () => {
  assert.deepEqual(readdirSync(pinnedLscDirectory).sort(), ["lsc", "lsc.cmd", "lsc.mjs", "lsc.ps1"]);
});

test("cmd runs PDD Kit's lsc.cmd, found through PATHEXT, with an argument that holds spaces passed through as one", { skip: process.platform === "win32" ? false : "cmd runs on Windows" }, async t => {
  const folders = scratch(t);
  await fakeLscPackage(folders.tools, echoLsc);
  // Windows names the variable Path: the one PATH below stands for it, with no second spelling beside it.
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"));
  const env = { ...inherited, USERPROFILE: folders.home, HOME: folders.home, PDD_KIT_TOOLS_HOME: folders.tools, PDD_KIT_LSC_HOME: realpathSync.native(join(folders.tools, "lemmascript", lscPin.version)), PATH: [pinnedLscDirectory, dirname(process.execPath), join(process.env.SystemRoot ?? "C:\\Windows", "System32")].join(delimiter) };
  const ran = spawnSync("cmd.exe", ["/d", "/s", "/c", '"lsc gen "a b" c"'], { cwd: folders.project, env, encoding: "utf8", windowsVerbatimArguments: true });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout.trim(), JSON.stringify(["gen", "a b", "c"]));
});

test("PowerShell runs PDD Kit's lsc from the lines tool env writes for it, with each argument as given", { skip: pwsh }, async t => {
  const folders = scratch(t);
  await fakeLscPackage(folders.tools, echoLsc);
  const { code, stdout, stderr } = toolEnv(["--shell", "powershell"], folders);
  assert.equal(code, 0, stderr);
  const script = `$ErrorActionPreference = 'Stop'\n$env:PATH = '${dirname(process.execPath).replaceAll("'", "''")}' + [IO.Path]::PathSeparator + $env:PATH\n${stdout}lsc gen 'a b' 'c"d'\nexit $LASTEXITCODE`;
  const ran = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", script], { cwd: folders.project, env: { ...process.env, HOME: folders.home, USERPROFILE: folders.home, PDD_KIT_TOOLS_HOME: folders.tools }, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout.trim(), JSON.stringify(["gen", "a b", 'c"d']));
});

test("npm packs PDD Kit's lsc launchers into the core package, the sh ones executable", () => {
  const npm = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(npm.status, 0, npm.stderr);
  const [packed] = JSON.parse(npm.stdout) as [{ files: { path: string; mode: number }[] }];
  const launchers = packed.files.filter(file => file.path.startsWith("bin/pinned-lsc/")).map(file => [file.path, file.mode]);
  assert.deepEqual(launchers.map(([path]) => path).sort(), ["bin/pinned-lsc/lsc", "bin/pinned-lsc/lsc.cmd", "bin/pinned-lsc/lsc.mjs", "bin/pinned-lsc/lsc.ps1"]);
  if (process.platform !== "win32") for (const [path, mode] of launchers) if (!String(path).endsWith(".cmd") && !String(path).endsWith(".ps1")) assert.ok(Number(mode) & 0o111, `${path} is executable`);
});

// A folder's name may hold a control character a terminal acts on, so each refusal names it as an account prints a path.
test("the pinned lsc's refusals name the tools folder quoted, each control in its name escaped", { skip: process.platform === "win32" ? "a name with a control character is a POSIX name" : false }, t => {
  const tools = join(temporary("pdd-kit-tools-controls-"), "to\u001b[2Jols");
  t.after(() => rmSync(dirname(tools), { recursive: true, force: true }));
  mkdirSync(join(tools, "lemmascript"), { recursive: true });
  const found = pinnedLsc({ PDD_KIT_TOOLS_HOME: tools }, dirname(tools));
  assert.ok(found !== undefined && "problem" in found, JSON.stringify(found));
  assert.match(found.problem, /isn't installed as PDD Kit installs it in "[^"]*to\\u001b\[2Jols\/lemmascript\/[^"]*": the folder isn't there/);
  assert.doesNotMatch(found.problem, /\u001b/);
});
