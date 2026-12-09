import "./support/setup.ts";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { absolutePathLines } from "../src/backends/path-program.ts";
import { dotnetProgram, dotnetSdk, projectSdk } from "../src/backends/pulse-csharp/dotnet.ts";
import { dotnetInstall, ocamlInstall, palcsInstall, palcsSdkPin, palcsSmoke, sdkGlobalJson } from "../src/backends/pulse-csharp/setup.ts";
import { posixSh } from "../src/backends/sh.ts";
import { csharpProjectFiles, releaseBuild } from "../src/backends/pulse-csharp/trust.ts";

const skipOnWindows = process.platform === "win32" ? "the stand-in dotnet is a shell script" : false;

/**
 * A folder holding a stand-in `dotnet` whose `--version` prints FAKE_SDK, or fails with FAKE_SDK unset, and writes the
 * global.json it found in its folder to `<folder>/seen`; and a folder of its own to run from.
 */
async function standIn(t: { after(fn: () => Promise<void>): void }) {
  const root = await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "dotnet"), [
    "#!/bin/sh",
    "PATH=/usr/bin:/bin",
    `cat global.json > "${join(root, "seen")}" 2>/dev/null || : > "${join(root, "seen")}"`,
    `[ "$1" = msbuild ] && { pwd > "${join(root, "msbuild-cwd")}"; printf '%s' "$FAKE_MSBUILD"; exit 0; }`,
    '[ "$1" = --version ] || exit 2',
    '[ -n "${FAKE_SDK:-}" ] || { echo "A compatible .NET SDK was not found." >&2; exit 155; }',
    'echo "$FAKE_SDK"',
    "",
  ].join("\n"));
  await chmod(join(bin, "dotnet"), 0o755);
  return { root, bin };
}

test("the pinned SDK is one version, and pdd-kit's own projects pin it with no roll-forward", () => {
  assert.equal(palcsSdkPin.version, "10.0.405");
  assert.deepEqual(JSON.parse(sdkGlobalJson), { sdk: { version: "10.0.405", rollForward: "disable" } });
});

test("dotnetSdk takes PATH's dotnet only when it runs exactly the pinned SDK under pdd-kit's global.json", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const env = { ...process.env, PATH: bin, FAKE_SDK: "10.0.405" };
  assert.equal(await dotnetSdk(env), join(bin, "dotnet"));
  assert.deepEqual(JSON.parse(await readFile(join(root, "seen"), "utf8")), { sdk: { version: "10.0.405", rollForward: "disable" } }, "the check runs in a folder holding only pdd-kit's global.json");
});

test("dotnetSdk refuses another SDK, or a dotnet that can't run the pinned one, and says how to install it", { skip: skipOnWindows }, async t => {
  const { bin } = await standIn(t);
  await assert.rejects(dotnetSdk({ ...process.env, PATH: `${bin}/../bin`, FAKE_SDK: "10.0.300" }), /\.NET SDK 10\.0\.405 exactly.*runs SDK 10\.0\.300.*dotnet-install\.sh --version 10\.0\.405/);
  await assert.rejects(dotnetSdk({ ...process.env, PATH: `${bin}/./`, FAKE_SDK: "" }), /\.NET SDK 10\.0\.405 exactly.*can't run it: A compatible \.NET SDK was not found\./);
});

test("dotnet comes from PATH's absolute folders only: a relative entry names the folder a command runs in", { skip: skipOnWindows }, async t => {
  const { root } = await standIn(t);
  assert.throws(() => dotnetProgram({ PATH: "bin" }), /dotnet isn't on PATH: install \.NET SDK 10\.0\.405 exactly/);
  assert.equal(dotnetProgram({ PATH: `bin:${join(root, "bin")}` }), join(root, "bin", "dotnet"));
  await assert.rejects(dotnetSdk({ ...process.env, PATH: "bin" }), /dotnet isn't on PATH/);
});

test("projectSdk records what the project's own folder selects, and says so when dotnet can't tell", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const project = join(root, "project");
  await mkdir(project);
  await writeFile(join(project, "global.json"), JSON.stringify({ sdk: { version: "9.0.100" } }));
  assert.equal(await projectSdk(join(bin, "dotnet"), project, { ...process.env, FAKE_SDK: "9.0.100" }), "9.0.100");
  assert.deepEqual(JSON.parse(await readFile(join(root, "seen"), "utf8")), { sdk: { version: "9.0.100" } }, "the project's own global.json, not pdd-kit's");
  assert.match(await projectSdk(join(bin, "dotnet"), project, { ...process.env, FAKE_SDK: "" }), /^unknown \(dotnet --version exited 155\)$/);
});

test("a dotnet checked under one DOTNET_ROOT isn't taken as checked under another", { skip: skipOnWindows }, async t => {
  const { bin } = await standIn(t);
  assert.equal(await dotnetSdk({ ...process.env, PATH: bin, DOTNET_ROOT: "/a", FAKE_SDK: "10.0.405" }), join(bin, "dotnet"));
  await assert.rejects(dotnetSdk({ ...process.env, PATH: bin, DOTNET_ROOT: "/b", FAKE_SDK: "10.0.300" }), /runs SDK 10\.0\.300/);
});

test("pdd-kit's own installs find dotnet and every other program in PATH's absolute folders, before the cd into the checkout", () => {
  for (const command of [dotnetInstall, ocamlInstall, palcsInstall, palcsSmoke]) assert.equal(command.argv[0], posixSh, "sh by its absolute path, never one a relative PATH entry finds");
  for (const command of [dotnetInstall, palcsInstall]) {
    assert.doesNotMatch(command.argv[2]!, /(?<=^|[\s(&|;])(?<!command )dotnet /m, "dotnet runs through `command`, never a shell function of that name");
    const script = command.argv[2]!;
    const guard = script.indexOf(absolutePathLines.join("\n"));
    assert.ok(guard >= 0 && guard < script.indexOf("dotnet "), "PATH keeps only its absolute folders before any dotnet runs");
  }
  const script = palcsInstall.argv[2]!;
  assert.ok(script.indexOf("unset CDPATH") >= 0 && script.indexOf("unset CDPATH") < script.indexOf('cd "$d"'), "the cd into the checkout reads no CDPATH");
});

test("palcs's build runs PATH's absolute dotnet in the checkout itself, whatever CDPATH, a relative PATH entry and opam's environment say", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const project = join(root, "project");
  const elsewhere = join(root, "elsewhere");
  const checkout = ".pdd-kit/vendor/pal-csharp";
  for (const folder of [join(project, checkout), join(elsewhere, checkout)]) {
    await mkdir(join(folder, ".git"), { recursive: true });
    await writeFile(join(folder, "dotnet"), `#!/bin/sh\necho "the checkout's own dotnet ran" > "${join(root, "wrong")}"\n`);
    await chmod(join(folder, "dotnet"), 0o755);
  }
  // palcsInstall's own lines, with what needs the network or opam stood in for: git and make do nothing, and opam's
  // environment puts the checkout first on PATH, as a relative folder.
  const script = palcsInstall.argv[2]!.split("\n").map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"/.test(line) ? ":"
      : line.startsWith('eval "$(opam env') ? `PATH="${checkout}:$PATH"`
        : line.replace("dotnet build Pal.slnx", 'dotnet --version > "$OLDPWD/../ran-in"; pwd >> "$OLDPWD/../ran-in"')).join("\n");
  const { spawn } = await import("node:child_process");
  const shells: [string, string][] = [[posixSh, script], ...existsSync("/bin/bash") ? [["/bin/bash", `dotnet() { echo "a shell function ran" > "${join(root, "wrong")}"; }\n${script}`] as [string, string]] : []];
  for (const [shell, text] of shells) {
    await rm(join(root, "ran-in"), { force: true });
    // stdin from /dev/null: on a socket, as a pipe from Node is, bash takes itself to be run by a remote shell and reads ~/.bashrc.
    const child = spawn(shell, ["-c", text], { cwd: project, env: { PATH: `${checkout}:${bin}`, CDPATH: elsewhere, FAKE_SDK: "10.0.405" }, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    assert.equal(await new Promise(done => child.on("close", done)), 0, `${shell}: ${stderr}`);
    // The shell's pwd is the folder as the system has it: macOS's temporary folder is behind a link.
    assert.deepEqual((await readFile(join(root, "ran-in"), "utf8")).trim().split("\n"), ["10.0.405", join(await realpath(project), checkout)], shell);
    await assert.rejects(readFile(join(root, "wrong")), shell);
  }
  assert.deepEqual(JSON.parse(await readFile(join(project, checkout, "global.json"), "utf8")), { sdk: { version: "10.0.405", rollForward: "disable" } });
});

/** Runs `run` with PATH holding only `bin`, and FAKE_MSBUILD set to `msbuild`'s JSON. */
async function withStandIn<T>(bin: string, msbuild: object, run: () => Promise<T>): Promise<T> {
  const saved = { PATH: process.env.PATH, FAKE_MSBUILD: process.env.FAKE_MSBUILD, FAKE_SDK: process.env.FAKE_SDK };
  Object.assign(process.env, { PATH: bin, FAKE_MSBUILD: JSON.stringify(msbuild), FAKE_SDK: "9.0.100" });
  try {
    return await run();
  } finally {
    for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
}

test("an evaluation that compiles nothing outside obj and bin fails, for the Release build and for CI's file list", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const project = join(root, "src", "Unit");
  await mkdir(project, { recursive: true });
  await writeFile(join(project, "Unit.csproj"), "<Project />");
  await writeFile(join(project, "Unit.cs"), "");
  const generated = [{ Identity: "obj/Generated.cs", FullPath: join(project, "obj", "Generated.cs") }];
  const build = await withStandIn(bin, { Properties: { DefineConstants: "TRACE" }, Items: { Compile: generated } }, () => releaseBuild([join(project, "Unit.cs")], root));
  assert.match(String(build), /no Compile item outside obj and bin \(\.NET SDK 9\.0\.100\)$/);
  const files = await withStandIn(bin, { Items: { Compile: generated, Reference: [{ Identity: "Pal.Annotations" }] } }, () => csharpProjectFiles("src/Unit/Unit.csproj", root));
  assert.match(String(files), /references pal-csharp's annotations, with no Compile item outside obj and bin$/);
});

test("CI's file list evaluates a nested project from its own folder, where its own global.json applies", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const project = join(root, "src", "Unit");
  await mkdir(project, { recursive: true });
  await writeFile(join(project, "Unit.csproj"), "<Project />");
  const files = await withStandIn(bin, { Items: { Compile: [{ Identity: "Unit.cs" }], Reference: [{ Identity: "Pal.Annotations" }] } }, () => csharpProjectFiles("src/Unit/Unit.csproj", root));
  assert.deepEqual(files, [join(project, "Unit.cs")], "an item without a full path is read from the project's folder");
  assert.equal((await readFile(join(root, "msbuild-cwd"), "utf8")).trim(), await realpath(project));
});
