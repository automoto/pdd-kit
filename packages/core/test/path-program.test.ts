import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { chmod, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { absolutePathFolders, absolutePathLines, programOnPath } from "../src/backends/path-program.ts";
import { posixPathText, readPosixFrom, readWindowsFrom, trimmed, windowsPathFolders, windowsPathText } from "../src/backends/path-folders.ts";
import { qualified } from "../src/backends/path-program.ts";
import { shProgram } from "../src/backends/sh.ts";
import { childEnv, commandProgram, launchArgs, programAt, programEnvironment, spawnProgramSync } from "../src/program-launch.ts";
import { writeStandIn } from "./support/stand-in.ts";

const posixOnly = process.platform === "win32" ? "the planted programs are sh scripts" : false;
const searchesFolderFirst = process.platform === "win32" ? false : "Windows' search for a program by its bare name looks in the folder it runs in first";
const planted = "#!/bin/sh\ntouch \"$(dirname \"$0\")/planted-ran\"\nexit 1\n";

test("a program comes only from PATH's absolute folders: never a relative or empty entry, a file that can't run, or a folder of its name", { skip: posixOnly }, async () => {
  const root = temporary("pdd-kit-path-program-");
  try {
    for (const folder of ["rel", "plain", "folder/tool", "runs", "later"]) await mkdir(join(root, folder), { recursive: true });
    for (const path of ["tool", "rel/tool", "runs/tool", "later/tool"]) {
      await writeFile(join(root, path), planted);
      await chmod(join(root, path), 0o755);
    }
    await writeFile(join(root, "plain", "tool"), planted);
    const PATH = ["", ".", "rel", join(root, "plain"), join(root, "folder"), join(root, "runs"), join(root, "later")].join(":");
    const before = process.cwd();
    process.chdir(root);
    try {
      assert.equal(programOnPath("tool", { PATH }, "linux"), join(root, "runs", "tool"));
      assert.equal(programOnPath("tool", { PATH: ".:rel:" }, "linux"), undefined);
      assert.equal(programOnPath("tool", {}, "linux"), undefined);
    } finally { process.chdir(before); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("a command's first word starts the program a path names, from the folder the command runs in, and a bare name only from PATH's absolute folders, on every platform", { skip: posixOnly }, async t => {
  const root = await realpath(temporary("pdd-kit-launch-file-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "tool"), planted);
  await chmod(join(root, "tool"), 0o755);
  assert.equal(commandProgram("tool", root, { PATH: `.::${root}` }, "linux"), join(root, "tool"));
  assert.equal(commandProgram("tool", root, { PATH: `.:rel:` }, "linux"), undefined, "no absolute folder holds it, so nothing is started, though the folder the command runs in has one");
  assert.equal(commandProgram("./tool", root, { PATH: "/usr/bin" }, "linux"), `${root}/./tool`, "a path names a file from the folder the command runs in");
  assert.equal(commandProgram("/opt/tool", "/work", { PATH: root }, "darwin"), "/opt/tool");
  assert.equal(commandProgram("C:\\tools\\cc.exe", "D:\\work", {}, "win32"), "C:\\tools\\cc.exe");
  assert.equal(commandProgram("tools\\cc.exe", "D:\\work", {}, "win32"), "D:\\work\\tools\\cc.exe", "a path names a file from the folder the command runs in");
  assert.equal(commandProgram("cc", "D:\\work", { PATH: ".;tools" }, "win32"), undefined, "no drive or share folder, so nothing is started");
  assert.equal(commandProgram("C:tools\\cc.exe", "D:\\work", {}, "win32"), undefined, "a drive with no folder names that drive's own current folder, not the command's");
  await mkdir(join(root, "real", "sub"), { recursive: true });
  await writeFile(join(root, "real", "tool"), planted);
  await chmod(join(root, "real", "tool"), 0o755);
  await symlink(join(root, "real", "sub"), join(root, "link"));
  const viaLink = commandProgram("../tool", join(root, "link"), {}, "linux");
  assert.equal(viaLink, `${join(root, "link")}/../tool`, "the path as written, never normalized");
  assert.equal(realpathSync.native(viaLink!), join(root, "real", "tool"), "which the file system reads by following the link, then ..");
  assert.equal(commandProgram("tools/", "/work", {}, "linux"), "/work/tools/", "a trailing / still names a folder");
});

// Git for Windows' sh reads a quoted word of its command line as a glob pattern, which keeps 8,191 characters and one
// backslash of each two. A Windows launch gives the sh pdd-kit selects the script in its environment instead. Here a
// comment longer than that comes first, so a script cut short would print nothing and exit 0. Elsewhere this system's
// sh runs the launch Git for Windows' sh would get.
test("on Windows, the sh pdd-kit selects gets an sh -c script whole, and runs it with the $0, arguments and environment it has elsewhere", { skip: shProgram() === undefined && "no sh" }, () => {
  const sh = shProgram()!;
  const git = { ProgramFiles: "C:\\Program Files" };
  const gitSh = "C:\\Program Files\\Git\\bin\\sh.exe";
  const atGit = (path: string) => path === gitSh;
  const script = `# ${"x".repeat(9_000)}\nprintf '%s\\n' "$0" "$@" "\${PDD_KIT_SH_SCRIPT-unset}" 'a\\\\b'\nexit 7`;
  const args = ["-c", script, "name", "a b", "c"];
  const env = { ...process.env, pdd_kit_sh_script: "echo another" };
  const launch = process.platform === "win32" ? launchArgs(sh, args, env) : launchArgs(gitSh, args, { ...env, ...git }, "win32", atGit);
  assert.deepEqual(Object.keys(launch.env).filter(name => name.toUpperCase() === "PDD_KIT_SH_SCRIPT"), ["PDD_KIT_SH_SCRIPT"], "Windows reads a variable's name in any case: the script's is the only one");
  // Started through the door every program starts by: on Windows it hands the script over itself, as launchArgs does
  // above; elsewhere it starts this system's sh with what Git for Windows' sh would get.
  const ran = process.platform === "win32" ? spawnProgramSync(programAt(sh), args, { encoding: "utf8", env }) : spawnProgramSync(programAt(sh), launch.args, { encoding: "utf8", env: launch.env });
  assert.equal(ran.stderr, "");
  assert.equal(ran.stdout, "name\na b\nc\nunset\na\\\\b\n");
  assert.equal(ran.status, 7);
  // Only the sh pdd-kit selects gets the script so, by its path in any case; any other program keeps its arguments.
  assert.equal(launchArgs("c:\\program files\\git\\bin\\SH.EXE", ["-c", "x"], git, "win32", atGit).env.PDD_KIT_SH_SCRIPT, "x");
  for (const file of ["C:\\tools\\sh.exe", "C:\\Program Files\\Git\\usr\\bin\\sh.exe", "C:\\Program Files\\Git\\bin\\bash.exe", "sh.exe"]) {
    assert.deepEqual(launchArgs(file, ["-c", "x"], git, "win32", atGit), { args: ["-c", "x"], env: git }, file);
  }
  assert.deepEqual(launchArgs("/bin/sh", ["-c", "x"], {}, "linux"), { args: ["-c", "x"], env: {} }, "elsewhere a launch is as given");
  // With PATH spelled two ways, each naming a Git, the sh selected for a launch is the one its environment names.
  const twoGits = { Path: "C:\\GitA\\cmd", PATH: "C:\\GitB\\cmd" };
  const inEither = (path: string) => /^C:\\Git[AB]\\(cmd\\git|bin\\sh)\.exe$/.test(path);
  const selected = shProgram("win32", twoGits, inEither)!;
  assert.equal(launchArgs(selected, ["-c", "x"], programEnvironment(twoGits, "win32"), "win32", inEither).env.PDD_KIT_SH_SCRIPT, "x", selected);
});

test("a program pdd-kit starts gets an environment that keeps Windows' search out of the folder it runs in, and an unchanged one elsewhere", () => {
  const env = { PATH: "C:\\bin", Other: "kept" };
  assert.deepEqual(childEnv(env, "win32"), { PATH: "C:\\bin", Other: "kept", NoDefaultCurrentDirectoryInExePath: "1" });
  assert.deepEqual(env, { PATH: "C:\\bin", Other: "kept" }, "the given environment is left as it was");
  assert.equal(childEnv(env, "linux"), env);
  assert.deepEqual(childEnv({ PATH: "C:\\bin", nodefaultcurrentdirectoryinexepath: "0" }, "win32"), { PATH: "C:\\bin", NoDefaultCurrentDirectoryInExePath: "1" }, "one spelling of the variable, whatever case another had");
  assert.deepEqual(childEnv({ Path: "C:\\bin;tools;.;;\\rooted;D:relative;\\\\server\\share\\bin;\"E:\\a;b\"", Other: "kept" }, "win32"), { Path: "C:\\bin;\\\\server\\share\\bin;\"E:\\a;b\"", Other: "kept", NoDefaultCurrentDirectoryInExePath: "1" }, "on Windows only PATH's drive and share folders reach the child, by PATH's own name, a folder with ; still quoted");
  const both = childEnv({ ...{ Path: "C:\\old;tools" }, PATH: "C:\\new;.", Other: "kept" }, "win32");
  assert.deepEqual(both, { PATH: "C:\\new", Other: "kept", NoDefaultCurrentDirectoryInExePath: "1" }, "one PATH, the spelling Node hands a child (the first in sort order), with only its drive and share folders");
  // An empty or missing PATH names the folder a shell such as Git for Windows' sh runs in, so it is never handed on.
  assert.deepEqual(childEnv({ Path: "tools;.;", SystemRoot: "D:\\Win" }, "win32"), { Path: "D:\\Win\\System32", SystemRoot: "D:\\Win", NoDefaultCurrentDirectoryInExePath: "1" }, "no drive or share folder: Windows' own");
  assert.deepEqual(childEnv({ Other: "kept", systemroot: "Windows" }, "win32"), { Other: "kept", systemroot: "Windows", Path: "C:\\Windows\\System32", NoDefaultCurrentDirectoryInExePath: "1" }, "no PATH, and a SystemRoot that names no drive: C:\\Windows's");
  for (const SystemRoot of ["D:\\a;tools", "D:\\\"a;b\""]) {
    const child = childEnv({ Path: ".", SystemRoot }, "win32");
    assert.deepEqual(absolutePathFolders(child, "win32"), ["C:\\Windows\\System32"], `SystemRoot ${SystemRoot}: PATH reads as one drive folder`);
    assert.equal(child.Path, "C:\\Windows\\System32");
  }
});

test("on Windows, once the pdd-kit command has set its environment, a program it starts by a bare name never comes from the folder it runs in", { skip: searchesFolderFirst }, async () => {
  const root = temporary("pdd-kit-search-path-only-");
  try {
    for (const folder of ["project", "bin"]) await mkdir(join(root, folder));
    writeStandIn(join(root, "project", "probe"), "#!/bin/sh\necho planted\n");
    writeStandIn(join(root, "bin", "probe"), "#!/bin/sh\necho from-path\n");
    const programLaunch = pathToFileURL(join(import.meta.dirname, "..", "src", "program-launch.ts")).href;
    const run = (setFirst: boolean) => {
      const script = `${setFirst ? `const { searchPathOnly } = await import(${JSON.stringify(programLaunch)}); searchPathOnly(); ` : ""}const { spawnSync } = await import("node:child_process"); process.stdout.write(spawnSync("probe", { encoding: "utf8" }).stdout ?? "");`;
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase())));
      return spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: join(root, "project"), env: { ...env, PATH: [join(root, "bin"), process.env.PATH].join(delimiter) }, encoding: "utf8" });
    };
    const unset = run(false);
    assert.equal(unset.stdout.trim(), "planted", `without it, Windows looks in the folder first (that is what this guards against): ${unset.stderr}`);
    const set = run(true);
    assert.equal(set.stdout.trim(), "from-path", set.stderr);
  } finally { await rm(root, { recursive: true, force: true }); }
});

const windowsOnly = process.platform === "win32" ? false : "Windows finds a program by its name with .exe, and looks in the folder a command runs in first";

test("on Windows, a program comes only from PATH's drive or share folders: never the folder the command runs in, a relative or drive-relative entry, a file without .exe, or a folder of its name", { skip: windowsOnly }, async () => {
  const root = temporary("pdd-kit-path-program-");
  try {
    for (const folder of ["rel", "plain", join("folder", "tool.exe"), "runs", "later"]) await mkdir(join(root, folder), { recursive: true });
    for (const path of ["tool.exe", join("rel", "tool.exe"), join("runs", "tool.exe"), join("later", "tool.exe")]) await writeFile(join(root, path), "");
    await writeFile(join(root, "plain", "tool"), "");
    const driveRelative = root.slice(2);
    const Path = ["", ".", "rel", join(driveRelative, "rel"), join(root, "plain"), join(root, "folder"), join(root, "runs"), join(root, "later")].join(";");
    const before = process.cwd();
    process.chdir(root);
    try {
      assert.equal(programOnPath("tool", { Path }), join(root, "runs", "tool.exe"));
      assert.equal(programOnPath("tool", { PATH: `.;rel;${join(driveRelative, "rel")};` }), undefined, "the folder the command runs in, and folders named from it, are never searched");
      assert.equal(programOnPath("tool", {}), undefined);
    } finally { process.chdir(before); }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("on Windows, a PATH folder counts only when it names its drive or share, whatever case PATH's name has and with ; inside quotes", () => {
  const Path = "C:\\Git\\cmd;\"D:\\with;semicolon\";\\drive-relative;relative;.;C:relative;\\\\server\\share\\bin;;";
  assert.deepEqual(absolutePathFolders({ Path }, "win32"), ["C:\\Git\\cmd", "D:\\with;semicolon", "\\\\server\\share\\bin"]);
  assert.deepEqual(absolutePathFolders({ PATH: Path }, "win32"), ["C:\\Git\\cmd", "D:\\with;semicolon", "\\\\server\\share\\bin"]);
  assert.deepEqual(absolutePathFolders({ PATH: "/usr/bin::.:rel:/opt/a b/bin" }, "linux"), ["/usr/bin", "/opt/a b/bin"]);
});

test("the shell lines keep only PATH's absolute folders, in order, and stop before anything runs when none is left", { skip: posixOnly }, async () => {
  const root = temporary("pdd-kit-path-lines-");
  try {
    const spaced = join(root, "a b");
    await mkdir(spaced);
    await writeFile(join(spaced, "named"), "#!/bin/sh\necho from-the-spaced-folder\n");
    await chmod(join(spaced, "named"), 0o755);
    await writeFile(join(root, "git"), planted);
    await chmod(join(root, "git"), 0o755);
    const run = (PATH: string, then: string) => spawnSync("/bin/sh", ["-c", ["set -eu", ...absolutePathLines, then].join("\n")], { cwd: root, env: { PATH }, encoding: "utf8" });

    for (const PATH of ["", ".", ".:..", "::rel"]) {
      const stopped = run(PATH, "git --version");
      assert.equal(stopped.status, 1, `PATH ${JSON.stringify(PATH)}`);
      assert.match(stopped.stderr, /PATH names no absolute folder/);
      assert.equal(existsSync(join(root, "planted-ran")), false, `PATH ${JSON.stringify(PATH)} ran the planted git`);
    }

    const kept = run(`:.:${spaced}:rel:/usr/bin:/bin:`, 'printf "%s\\n" "$PATH"; named');
    assert.equal(kept.status, 0, kept.stderr);
    assert.equal(kept.stdout, `${spaced}:/usr/bin:/bin\nfrom-the-spaced-folder\n`);

    const git = run(".:/usr/bin:/bin", "git --version");
    assert.equal(existsSync(join(root, "planted-ran")), false, "the planted git in the folder the lines run in never runs");
    assert.equal(git.status, 0, git.stderr);
    assert.match(git.stdout, /^git version /, "the git of an absolute folder runs instead");
  } finally { await rm(root, { recursive: true, force: true }); }
});

const seeded = (seed: number) => (n: number): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};

test("trimmed takes off exactly what JavaScript's trim does, for every one of the 65,536 code units at either end", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    for (const text of [c, `${c}x${c}`, `${c}${c}x y${c}`]) assert.equal(trimmed(text), text.trim(), `code unit ${unit.toString(16)}`);
  }
  assert.equal(trimmed(" ".repeat(1_000_000)), "", "a million spaces, in a loop, not a recursion");
});

test("the PATH rule agrees with its contracts on generated PATHs, with characters outside the BMP and lone surrogates", () => {
  const random = seeded(0x9a7f01de);
  const separator = (c: string) => c === "\\" || c === "/";
  const driveOrShare = (path: string): boolean => {
    if (/^[A-Za-z]$/.test(path.slice(0, 1)) && path.slice(1, 2) === ":" && separator(path.slice(2, 3))) return true;
    if (!separator(path.slice(0, 1)) || !separator(path.slice(1, 2))) return false;
    for (let j = 3; j < path.length; j++) {
      if (!separator(path.slice(j, j + 1))) continue;
      const between = [...path.slice(2, j)].every(c => !separator(c));
      return between && path.slice(j + 1, j + 2) !== "" && !separator(path.slice(j + 1, j + 2));
    }
    return false;
  };
  const pieces = ["C:\\bin", "z:/a b", "\\\\server\\share", "C:", "Z:", "\\\\", "\\", "//", "/", "server", "a b", ";", ";", "\"", "\"", ".", "tools", " ", "\t", "\u00a0", "\u3000", "\ufeff", "\u2028", "\u{1f600}", "\ud800", "x\udfff", ":", "\u212a"];
  let kept = 0;
  for (let i = 0; i < 2_000; i++) {
    const path = Array.from({ length: random(10) }, () => pieces[random(pieces.length)]!).join("");
    const read = readWindowsFrom(path, 0, false, "", []);
    assert.deepEqual(windowsPathFolders(path), read, JSON.stringify(path));
    assert.equal(qualified(path), driveOrShare(path), `qualified: ${JSON.stringify(path)}`);
    const absolute = absolutePathFolders({ Path: path }, "win32");
    assert.deepEqual(absolute, read.filter(folder => driveOrShare(folder)), JSON.stringify(path));
    assert.deepEqual(absolutePathFolders({ PATH: path }, "linux"), readPosixFrom(path, 0, "", []).filter(folder => folder.startsWith("/")), JSON.stringify(path));
    assert.deepEqual(readPosixFrom(path, 0, "", []), path.split(":"), JSON.stringify(path));
    kept += absolute.length;
  }
  assert.ok(kept > 300, `drive and share folders drawn often: ${kept}`);
  assert.deepEqual(windowsPathFolders(";".repeat(1_000_000)), [], "a million separators, in a loop, not a recursion");
  assert.equal(absolutePathFolders({ PATH: "/a:".repeat(200_000) }, "linux").length, 200_000);
});

test("a child's PATH written from absolute folders reads back as exactly those folders, in their order", () => {
  const random = seeded(0x51de0aa7);
  const windowsFolders = ["C:\\bin", "D:\\with;semicolon", "\\\\server\\share\\bin", "C:/a b", "E:\\x;y;z", "C:\\\u{1f600}", "C:\\\ud800"];
  const posixFolders = ["/usr/bin", "/opt/a b", "/x;y", "/\u{1f600}", "/\ud800"];
  for (let i = 0; i < 1_000; i++) {
    const windows = Array.from({ length: random(6) }, () => windowsFolders[random(windowsFolders.length)]!);
    assert.deepEqual(absolutePathFolders({ PATH: windowsPathText(windows) }, "win32"), windows, JSON.stringify(windows));
    const posix = Array.from({ length: random(6) }, () => posixFolders[random(posixFolders.length)]!);
    assert.deepEqual(absolutePathFolders({ PATH: posixPathText(posix) }, "linux"), posix, JSON.stringify(posix));
    if (posix.length > 0) assert.deepEqual(readPosixFrom(posixPathText(posix), 0, "", []), posix, "unfiltered, nothing else");
  }
});
