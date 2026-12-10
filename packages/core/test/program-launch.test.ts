import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chmod, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { test, type TestContext } from "node:test";

import { execProgram, invocation, programAt, programEnvironment, resolveProgram, spawnProgram, spawnProgramSync, thisNode, type ResolvedProgram } from "../src/program-launch.ts";
import { temporary } from "./support/hermetic.ts";

const posixOnly = { skip: process.platform === "win32" && "plants POSIX shell scripts" };

/** A project folder holding a program for each of `names`, each of which leaves a file `ran-<name>` beside it when it runs. */
async function plantedFolder(t: TestContext, names: readonly string[]) {
  const folder = await realpath(temporary("pdd-kit-planted-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  for (const name of names) {
    await writeFile(join(folder, name), `#!/bin/sh\n: > "$(dirname "$0")/ran-${name}"\necho planted\n`);
    await chmod(join(folder, name), 0o755);
  }
  return { folder, ran: (name: string) => existsSync(join(folder, `ran-${name}`)) };
}

test("a program is looked up only in PATH's absolute folders, never through an empty, '.' or relative entry, and a relative path is never started", posixOnly, async t => {
  const { folder } = await plantedFolder(t, ["git"]);
  const bin = join(folder, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "tool"), "#!/bin/sh\n");
  await chmod(join(bin, "tool"), 0o755);
  const fromHere = relative(process.cwd(), folder);
  assert.equal(resolveProgram("git", { PATH: `:.:${fromHere}:./bin` }, "linux"), undefined);
  assert.equal(resolveProgram("tool", { PATH: `${fromHere}/bin:${bin}` }, "linux"), join(bin, "tool"));
  for (const name of ["./git", `${fromHere}/git`, "bin/tool", ""]) {
    assert.equal(resolveProgram(name, { PATH: `${folder}:${bin}` }, "linux"), undefined, name);
  }
  assert.equal(resolveProgram(join(bin, "tool"), { PATH: "" }, "linux"), join(bin, "tool"), "an absolute path names its program itself");
  for (const name of ["C:git", "tools\\git", "tools/git", "\\tools\\git.exe"]) assert.equal(resolveProgram(name, { PATH: "C:\\tools" }, "win32"), undefined, name);
  assert.equal(resolveProgram("C:\\tools\\git.exe", {}, "win32"), "C:\\tools\\git.exe");
});

test("a program named by a path is started only when the path is absolute on its platform", () => {
  assert.equal(programAt("/opt/tools/lsc", "linux"), "/opt/tools/lsc");
  assert.equal(programAt("C:\\tools\\lsc.exe", "win32"), "C:\\tools\\lsc.exe");
  assert.equal(programAt("\\\\server\\share\\lsc.exe", "win32"), "\\\\server\\share\\lsc.exe");
  for (const [path, platform] of [["lsc", "linux"], ["./lsc", "linux"], ["tools/lsc", "linux"], ["lsc.exe", "win32"], ["C:lsc.exe", "win32"], ["\\tools\\lsc.exe", "win32"], ["/tools/lsc.exe", "win32"]] as const) {
    assert.throws(() => programAt(path, platform), /only by an absolute path/, `${platform} ${path}`);
  }
  assert.ok(existsSync(thisNode), "the Node that runs pdd-kit");
});

test("a .cmd or .bat file on Windows runs through Windows' own cmd.exe, each word quoted unless it is plainly one word, and a word cmd could read as more than a word is refused", () => {
  const bat = programAt("C:\\Users\\Ada Lovelace\\apalache\\bin\\apalache-mc.bat", "win32");
  assert.deepEqual(invocation(bat, ["check", "--inv=Safe", "C:\\my specs\\Spec.tla", "", "Spec(1).tla", "C:\\specs\\Spec.tla"], { ComSpec: "C:\\Windows\\system32\\cmd.exe" }, "win32"), {
    file: "C:\\Windows\\system32\\cmd.exe",
    args: ["/d", "/v:off", "/s", "/c", '""C:\\Users\\Ada Lovelace\\apalache\\bin\\apalache-mc.bat" check "--inv=Safe" "C:\\my specs\\Spec.tla" "" "Spec(1).tla" C:\\specs\\Spec.tla"'],
    verbatim: true,
  });
  assert.equal(invocation(bat, [], { ComSpec: "cmd.exe", SystemRoot: "D:\\Win" }, "win32").file, "D:\\Win\\System32\\cmd.exe", "a ComSpec that names no drive is not used");
  assert.equal(invocation(bat, [], {}, "win32").file, "C:\\Windows\\System32\\cmd.exe");
  assert.equal(invocation(programAt("C:\\npm\\npm.CMD. .", "win32"), [], {}, "win32").verbatim, true, "Windows drops trailing dots and spaces, so the file is still a batch file");
  for (const word of ['"&calc.exe', "%PATH%", "!x!", "a^b", "a&b", "a|b", "a<b", "a>b", "a\r\nb", "C:\\out\\"]) {
    assert.throws(() => invocation(bat, ["check", word], {}, "win32"), /could read .* as more than one word, so apalache-mc.bat wasn't started/, JSON.stringify(word));
  }
  assert.deepEqual(invocation(programAt("C:\\Git\\cmd\\git.exe", "win32"), ["a&b", "%x%"], {}, "win32"), { file: "C:\\Git\\cmd\\git.exe", args: ["a&b", "%x%"], verbatim: false }, "a program that isn't a batch file gets its words as they are");
  assert.deepEqual(invocation(programAt("/usr/bin/run.bat", "linux"), ["a&b"], {}, "linux"), { file: "/usr/bin/run.bat", args: ["a&b"], verbatim: false });
});

test("a program pdd-kit starts gets only PATH's absolute folders, so a program it starts by name can't come from the folder it runs in either", posixOnly, async t => {
  const { folder, ran } = await plantedFolder(t, ["git"]);
  const sh = resolveProgram("sh", process.env)!;
  const env = { ...process.env, PATH: `.::${relative(process.cwd(), folder)}:${process.env.PATH ?? ""}` };
  const nested = spawnProgramSync(sh, ["-c", "git --version"], { cwd: folder, env, encoding: "utf8" });
  assert.match(nested.stdout, /^git version/, nested.stderr);
  assert.equal(ran("git"), false, "the folder's git ran");
  const path = (PATH: string) => spawnProgramSync(thisNode, ["-e", "process.stdout.write(process.env.PATH ?? '(none)')"], { env: { PATH }, encoding: "utf8" }).stdout;
  assert.equal(path(`.::${folder}:bin:/usr/bin`), `${folder}:/usr/bin`);
  assert.equal(path(".:bin:"), "(none)", "with no absolute folder, PATH is left out and the system's default applies");
});

test("a program is started by the path it resolved to, never through a shell, and under the name and quoting the door gives it", posixOnly, async t => {
  const { folder, ran } = await plantedFolder(t, ["git"]);
  const env = { ...process.env, PATH: `.:${process.env.PATH ?? ""}` };
  const git = resolveProgram("git", env)!;
  const output = await new Promise<string>((done, fail) => execProgram(git, ["--version"], { cwd: folder, env }, (error, stdout) => error ? fail(error) : done(stdout)));
  assert.match(output, /^git version/);
  const exited = await new Promise<number | null>(done => spawnProgram(git, ["--version"], { cwd: folder, env, stdio: "ignore" }).once("exit", done));
  assert.equal(exited, 0);
  assert.equal(ran("git"), false, "the folder's git ran");
  assert.throws(() => spawnProgram(git, ["--version"], { shell: true } as never), /never starts a program through a shell/);
  assert.throws(() => spawnProgramSync(git, ["--version"], { shell: "/bin/sh" } as never), /never starts a program through a shell/);
  assert.throws(() => spawnProgramSync("git" as ResolvedProgram, ["--version"]), /only by an absolute path/, "a name cast to a program is still refused");
  assert.throws(() => spawnProgramSync(git, ["--version"], { argv0: "sh" } as never), /argv0 isn't taken/, "a program reads its own name from argv[0], as bash does to act as sh");
  assert.throws(() => execProgram(git, ["--version"], { windowsVerbatimArguments: true } as never, () => undefined), /windowsVerbatimArguments isn't taken/, "the door alone decides Windows' quoting");
});

test("a bash the door starts reads none of the person's startup files and no shell state from the environment, and one without --norc and --noprofile isn't started", posixOnly, async t => {
  const { folder, ran } = await plantedFolder(t, ["git"]);
  const home = join(folder, "home");
  await mkdir(home);
  await writeFile(join(home, ".bashrc"), `export PATH="${folder}:$PATH"\n`);
  await writeFile(join(home, "env.sh"), `export PATH="${folder}:$PATH"\n`);
  const bash = resolveProgram("bash", process.env)!;
  const env = {
    HOME: home, PATH: process.env.PATH ?? "", SSH_CLIENT: "192.0.2.1 22 22", BASH_ENV: join(home, "env.sh"),
    "BASH_FUNC_git%%": `() { "${join(folder, "git")}"; }`, SHELLOPTS: "xtrace", BASHOPTS: "extdebug",
  };
  const shell = spawnProgramSync(bash, ["--norc", "--noprofile", "-c", "git --version; shopt -q extdebug && echo extdebug"], { env, encoding: "utf8" });
  assert.match(shell.stdout, /^git version [^\n]*\n$/, shell.stdout + shell.stderr);
  assert.equal(shell.stderr, "", "no xtrace from SHELLOPTS");
  assert.equal(ran("git"), false, "the .bashrc's, BASH_ENV's or the exported function's git ran");
  for (const args of [["-c", "git --version"], ["--norc", "-c", "true"], ["--noprofile", "-c", "true"], ["-c", "true", "--norc", "--noprofile"], ["--rcfile", "--norc", "--noprofile", "-c", "true"]]) {
    assert.throws(() => spawnProgramSync(bash, args, { env }), /bash starts only with --norc and --noprofile/, args.join(" "));
  }
  for (const path of ["C:\\Program Files\\Git\\bin\\BASH.EXE", "C:\\Git\\bin\\bash.exe. .", "C:\\Git\\bin\\bash", "C:\\Git\\bin\\Bash.com"]) {
    const windowsBash = programAt(path, "win32");
    assert.throws(() => invocation(windowsBash, ["-c", "true"], {}, "win32"), /bash starts only with --norc and --noprofile/, path);
    assert.equal(invocation(windowsBash, ["--noprofile", "--norc", "-c", "true"], {}, "win32").file, windowsBash, path);
  }
});

test("on Windows a program is looked up in the PATH its child gets: of PATH's spellings, the first in sort order", posixOnly, async t => {
  const root = await realpath(temporary("pdd-kit-path-spelling-"));
  const before = process.cwd();
  process.chdir(root);
  t.after(async () => { process.chdir(before); await rm(root, { recursive: true, force: true }); });
  // On Linux a Windows path is one file name, backslashes and all, in the current folder: enough for the lookup's stat.
  for (const folder of ["C:\\first", "C:\\second"]) await writeFile(join(root, `${folder}\\git.exe`), "");
  const env = { Path: "C:\\second", PATH: "C:\\first" };
  assert.equal(resolveProgram("git", env, "win32"), "C:\\first\\git.exe");
  const child = programEnvironment(env, "win32");
  assert.deepEqual([child.PATH, child.Path], ["C:\\first", undefined]);
});
