import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, realpath, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { absolutePathLines } from "../src/backends/path-program.ts";
import { dotnetEnv, dotnetProgram, dotnetSdk, dotnetSdkHome, projectSdk } from "../src/backends/pulse-csharp/dotnet.ts";
import { dotnetInstall, ocamlInstall, palcsCheckout, palcsFStar, palcsInstall, palcsPin, palcsSdkPin, palcsSmoke, sdkGlobalJson } from "../src/backends/pulse-csharp/setup.ts";
import { posixSh } from "../src/backends/sh.ts";
import { systemLine } from "../src/backends/system.ts";
import { csharpProjectFiles, releaseBuild } from "../src/backends/pulse-csharp/trust.ts";

const skipOnWindows = process.platform === "win32" ? "the stand-in dotnet is a shell script" : false;

/**
 * A folder holding a stand-in `dotnet` whose `--version` prints FAKE_SDK, or fails with FAKE_SDK unset, and writes the
 * global.json it found in its folder to `<folder>/seen`; and a folder of its own to run from.
 */
async function standIn(t: { after(fn: () => Promise<void>): void }) {
  const root = temporary("pdd-kit-dotnet-");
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
    assert.ok(guard >= 0 && guard < script.search(/dotnet["\s]/), "PATH keeps only its absolute folders before any dotnet runs");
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
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^git_own/.test(line) ? ":"
      : line.startsWith('eval "$(opam env') ? `PATH="${checkout}:$PATH"`
        : line.replace('"$dotnet" build Pal.slnx', '"$dotnet" --version > "$OLDPWD/../ran-in"; pwd >> "$OLDPWD/../ran-in"')).join("\n");
  const { spawn } = await import("node:child_process");
  const shells: [string, string][] = [[posixSh, script], ...existsSync("/bin/bash") ? [["/bin/bash", `dotnet() { echo "a shell function ran" > "${join(root, "wrong")}"; }\n${script}`] as [string, string]] : []];
  for (const [shell, text] of shells) {
    await rm(join(root, "ran-in"), { force: true });
    // stdin from /dev/null: on a socket, as a pipe from Node is, bash takes itself to be run by a remote shell and reads ~/.bashrc.
    const child = spawn(shell, ["-c", text], { cwd: project, env: { PATH: `${checkout}:${bin}`, CDPATH: elsewhere, FAKE_SDK: "10.0.405", PDD_KIT_TOOLS_HOME: join(root, "no-tools") }, stdio: ["ignore", "ignore", "pipe"] });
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

/**
 * A stand-in dotnet at `program` that lists `listed` as its SDK and prints it for `--version`, and appends each run's
 * arguments, folder, DOTNET_ROOT, DOTNET_CLI_TELEMETRY_OPTOUT and DOTNET_SKIP_FIRST_TIME_EXPERIENCE to `log`.
 */
async function sdkStandIn(program: string, listed: string, log: string) {
  await mkdir(join(program, ".."), { recursive: true });
  await writeFile(program, [
    "#!/bin/sh",
    `printf '%s|%s|%s|%s|%s\\n' "$*" "$(pwd)" "\${DOTNET_ROOT:-}" "\${DOTNET_CLI_TELEMETRY_OPTOUT:-}" "\${DOTNET_SKIP_FIRST_TIME_EXPERIENCE:-}" >> "${log}"`,
    `[ "$1" = --list-sdks ] && { echo "${listed} [${join(program, "..", "sdk")}]"; exit 0; }`,
    `[ "$1" = --version ] && { echo "${listed}"; exit 0; }`,
    "exit 0",
    "",
  ].join("\n"));
  await chmod(program, 0o755);
}

test("pdd-setup installs the pinned SDK into its own folder in pdd-kit's tools folder, never onto PATH", () => {
  const script = dotnetInstall.argv[2]!;
  assert.match(script, /^sdk="\$tools\/dotnet-sdk\/10\.0\.405"$/m);
  assert.match(script, /bash "\$script" --version 10\.0\.405 --install-dir "\$sdk" --no-path$/m);
  assert.ok(script.indexOf("pinned_sdk && exit 0") < script.indexOf("command dotnet --list-sdks"), "the pinned folder is asked first");
});

test("with a system dotnet that lacks the pinned SDK, setup installs it into the tools folder, palcs's build and dotnetSdk take it from there, and the next setup installs nothing", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-folder-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = join(root, "tools");
  const pinned = join(tools, "dotnet-sdk", "10.0.405", "dotnet");
  const log = join(root, "log");
  // The system's dotnet, first on PATH, has 10.0.404 only, as ubuntu-latest's does.
  const bin = join(root, "bin");
  await sdkStandIn(join(bin, "dotnet"), "10.0.404", log);
  // curl writes Microsoft's script; the script records its arguments and puts a dotnet with the pinned SDK in --install-dir.
  await writeFile(join(bin, "curl"), [
    "#!/bin/sh",
    'while [ "$#" -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done',
    `cat > "$out" <<'SCRIPT'`,
    `echo "$*" > "${join(root, "installed-with")}"`,
    'while [ "$#" -gt 0 ]; do [ "$1" = --install-dir ] && dir="$2"; shift; done',
    'mkdir -p "$dir"',
    `cp "${join(root, "pinned-dotnet")}" "$dir/dotnet"`,
    "SCRIPT",
    "",
  ].join("\n"));
  await chmod(join(bin, "curl"), 0o755);
  await sdkStandIn(join(root, "pinned-dotnet"), "10.0.405", log);
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  const install = async () => {
    const { spawnSync } = await import("node:child_process");
    const ran = spawnSync(dotnetInstall.argv[0]!, dotnetInstall.argv.slice(1), { cwd: root, env, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
  };
  await install();
  assert.equal((await readFile(join(root, "installed-with"), "utf8")).trim(), `--version 10.0.405 --install-dir ${join(tools, "dotnet-sdk", "10.0.405")} --no-path`);
  assert.ok(existsSync(pinned));
  // A second setup finds it there and downloads nothing.
  await rm(join(root, "installed-with"));
  await install();
  assert.ok(!existsSync(join(root, "installed-with")), "nothing is installed twice");

  // palcs's build runs the pinned folder's dotnet, with DOTNET_ROOT on that folder, never the system's.
  const project = join(root, "project");
  const checkout = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(checkout, ".git"), { recursive: true });
  const script = palcsInstall.argv[2]!.split("\n").map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  await writeFile(log, "");
  const { spawnSync } = await import("node:child_process");
  const built = spawnSync(posixSh, ["-c", script], { cwd: project, env, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  const runs = (await readFile(log, "utf8")).trim().split("\n");
  const home = join(tools, "dotnet-sdk", "10.0.405");
  assert.deepEqual(runs.filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|${home}|1|1`], runs.join("\n"));
  assert.ok(!runs.some(line => line.startsWith("build ") && !line.includes(home)), "the system's dotnet builds nothing");

  // pdd-kit's own projects take the same dotnet, with the same environment.
  assert.equal(dotnetSdkHome(env), home);
  assert.equal(await dotnetSdk(env), pinned);
  assert.deepEqual(dotnetEnv(pinned, env), { DOTNET_ROOT: home, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1" });
  assert.deepEqual(dotnetEnv(join(bin, "dotnet"), env), {}, "a dotnet from PATH runs with the environment as it is");
  assert.ok((await readFile(log, "utf8")).includes(`--version|`), "dotnetSdk checked the pinned folder's dotnet under pdd-kit's global.json");
});

test("a tools folder whose dotnet lacks the pinned SDK is passed over for PATH's, which global.json then checks", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-folder-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = join(root, "tools");
  const log = join(root, "log");
  await sdkStandIn(join(tools, "dotnet-sdk", "10.0.405", "dotnet"), "10.0.404", log);
  await sdkStandIn(join(root, "bin", "dotnet"), "10.0.405", log);
  const env = { PATH: `${join(root, "bin")}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  assert.equal(await dotnetSdk(env), join(root, "bin", "dotnet"));
  const project = join(root, "project");
  const checkout = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(checkout, ".git"), { recursive: true });
  const script = palcsInstall.argv[2]!.split("\n").map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  await writeFile(log, "");
  const { spawnSync } = await import("node:child_process");
  const built = spawnSync(posixSh, ["-c", script], { cwd: project, env, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual((await readFile(log, "utf8")).trim().split("\n").filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|||`]);
});

/** What `script`'s `sdk` comes to under `env`, run from `cwd`. */
function shellSdkFolder(script: string, env: NodeJS.ProcessEnv, cwd: string): string {
  const lines = script.split("\n");
  const from = lines.findIndex(line => line.startsWith('tools="${PDD_KIT_TOOLS_HOME:-}"'));
  const to = lines.findIndex(line => line.startsWith('sdk="$tools/'));
  assert.ok(from >= 0 && to > from, "the script sets sdk from PDD_KIT_TOOLS_HOME");
  const ran = spawnSync(posixSh, ["-c", [...lines.slice(from, to + 1), 'printf %s "$sdk"'].join("\n")], { cwd, env, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  return ran.stdout;
}

test("setup's shell and pdd-kit's own projects name one folder for the pinned SDK, whatever whitespace PDD_KIT_TOOLS_HOME has", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-home-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  // HOME as Node's homedir() reads it (the test's own), so the default is one folder for both.
  // A link whose `..` leads elsewhere than its name's: link -> deep/inner, so link/.. is deep to the system and root to
  // Node's path.resolve. Both pick by the name, never by following the link.
  await mkdir(join(root, "deep", "inner"), { recursive: true });
  const { symlink } = await import("node:fs/promises");
  await symlink(join(root, "deep", "inner"), join(root, "link"));
  const cases: [string, NodeJS.ProcessEnv][] = [
    ["padded", { HOME: homedir(), PDD_KIT_TOOLS_HOME: `  ${join(root, "tools")}\t ` }],
    ["blank", { HOME: homedir(), PDD_KIT_TOOLS_HOME: " \t " }],
    ["unset", { HOME: homedir() }],
    ["relative", { HOME: homedir(), PDD_KIT_TOOLS_HOME: "tools" }],
    ["a link before ..", { HOME: homedir(), PDD_KIT_TOOLS_HOME: `${root}/link/../tools` }],
    ["relative . and .. and //", { HOME: homedir(), PDD_KIT_TOOLS_HOME: "./a//b/../tools/." }],
    ["relative .. above the folder", { HOME: homedir(), PDD_KIT_TOOLS_HOME: "../tools" }],
  ];
  const cwd = process.cwd();
  // From a folder reached through the link too: Node's process.cwd() is the real folder, and so is the shell's pwd -P.
  for (const from of [root, join(root, "link")]) {
    process.chdir(from);
    try {
      for (const [what, env] of cases) {
        for (const command of [dotnetInstall, palcsInstall]) assert.equal(shellSdkFolder(command.argv[2]!, env, from), dotnetSdkHome(env), `${what}, from ${from}`);
      }
    } finally {
      process.chdir(cwd);
    }
  }
  assert.equal(dotnetSdkHome(cases[4]![1]), join(root, "tools", "dotnet-sdk", "10.0.405"), "a link before .. is read by its name");
  assert.equal(dotnetSdkHome(cases[1]![1]), join(homedir(), ".pdd-kit", "tools", "dotnet-sdk", "10.0.405"), "a blank override is the default");
  assert.equal(dotnetSdkHome(cases[0]![1]), join(root, "tools", "dotnet-sdk", "10.0.405"), "a padded override is the folder it names");
});

test("a tools folder's dotnet whose --list-sdks fails, or lists the pinned SDK only outside its own DOTNET_ROOT, is neither taken nor counted as installed", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-folder-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = join(root, "tools");
  const home = join(tools, "dotnet-sdk", "10.0.405");
  const log = join(root, "log");
  // The system's dotnet lacks the pinned SDK, and curl serves a script that only records that it ran.
  await sdkStandIn(join(root, "bin", "dotnet"), "10.0.404", log);
  await writeFile(join(root, "bin", "curl"), `#!/bin/sh\nwhile [ "$#" -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done\necho 'echo ran > "${join(root, "installed")}"' > "$out"\n`);
  await chmod(join(root, "bin", "curl"), 0o755);
  const env = { PATH: `${join(root, "bin")}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  const project = join(root, "project");
  const checkout = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(checkout, ".git"), { recursive: true });
  const build = palcsInstall.argv[2]!.split("\n").map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  for (const [what, body] of [
    ["exits 1 after listing it", `echo "10.0.405 [${home}/sdk]"; exit 1`],
    ["lists it only under another DOTNET_ROOT", `[ "\${DOTNET_ROOT:-}" = "${home}" ] && { echo "10.0.404 [${home}/sdk]"; exit 0; }; echo "10.0.405 [${home}/sdk]"`],
    ["lists it beside a line that isn't an SDK", `echo "10.0.405 [${home}/sdk]"; echo "A newer SDK is available."`],
  ] as const) {
    await mkdir(home, { recursive: true });
    await writeFile(join(home, "dotnet"), `#!/bin/sh\n[ "$1" = --list-sdks ] || exit 2\n${body}\n`);
    await chmod(join(home, "dotnet"), 0o755);
    await rm(join(root, "installed"), { force: true });
    const installed = spawnSync(dotnetInstall.argv[0]!, dotnetInstall.argv.slice(1), { cwd: root, env, encoding: "utf8" });
    assert.equal(installed.status, 0, `${what}: ${installed.stderr}`);
    assert.ok(existsSync(join(root, "installed")), `${what}: setup doesn't count the tools folder's SDK as installed`);
    await writeFile(log, "");
    const built = spawnSync(posixSh, ["-c", build], { cwd: project, env, encoding: "utf8" });
    assert.equal(built.status, 0, `${what}: ${built.stderr}`);
    assert.deepEqual((await readFile(log, "utf8")).trim().split("\n").filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|||`], `${what}: palcs builds with PATH's dotnet`);
    await assert.rejects(dotnetSdk(env), new RegExp(`${join(root, "bin", "dotnet").replaceAll("/", "\\/")}, under a global\\.json that pins it, runs SDK 10\\.0\\.404`), what);
  }
});

/**
 * A pal-csharp checkout whose palcs launcher, and the palcs.dll the tools folder's dotnet runs, each log how they ran and
 * write an empty diagnostics.json into the folder after -o.
 */
async function palcsStandIns(root: string) {
  const checkout = join(root, "checkout");
  const bin = join(checkout, "src", "Pal.Tool", "bin", "Debug", "net10.0");
  await mkdir(bin, { recursive: true });
  const log = join(root, "palcs-log");
  const writeOut = 'while [ "$#" -gt 0 ]; do [ "$1" = -o ] && { mkdir -p "$2"; echo "[]" > "$2/diagnostics.json"; }; shift; done';
  await writeFile(join(bin, "palcs"), `#!/bin/sh\necho "launcher $*" >> "${log}"\n${writeOut}\n`);
  await chmod(join(bin, "palcs"), 0o755);
  await writeFile(join(bin, "palcs.dll"), "");
  const home = join(root, "tools", "dotnet-sdk", "10.0.405");
  await mkdir(home, { recursive: true });
  await writeFile(join(home, "dotnet"), [
    "#!/bin/sh",
    `[ "$1" = --list-sdks ] && { echo "10.0.405 [${home}/sdk]"; exit 0; }`,
    `echo "muxer $*" >> "${log}"`,
    "shift",
    writeOut,
    "",
  ].join("\n"));
  await chmod(join(home, "dotnet"), 0o755);
  return { checkout, log, home };
}

test("palcs runs as palcs.dll under the tools folder's dotnet when that folder has the pinned SDK, in setup's smoke, check, prove, CI and the report tool; else as its own launcher", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-runtime-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  const dll = join(checkout, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs.dll");
  const { palcsLines } = await import("../src/backends/pulse-csharp/setup.ts");
  const { pulseCsharp } = await import("../src/backends/pulse-csharp/index.ts");
  const shellPalcs = async (env: NodeJS.ProcessEnv) => {
    await writeFile(log, "");
    const ran = spawnSync(posixSh, ["-c", [`d="${checkout}"`, ...palcsLines, `palcs -o "${join(root, "out")}" A.cs`].join("\n")], { cwd: root, env, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
    return (await readFile(log, "utf8")).trim();
  };
  const env = { PATH: "/usr/bin:/bin", HOME: root, PDD_KIT_TOOLS_HOME: join(root, "tools") };
  assert.equal(await shellPalcs(env), `muxer ${dll} -o ${join(root, "out")} A.cs`);
  assert.equal(await shellPalcs({ ...env, PDD_KIT_TOOLS_HOME: join(root, "no-tools") }), `launcher -o ${join(root, "out")} A.cs`);
  // Every script that runs palcs defines it this way, after the checkout is named.
  const check = pulseCsharp.commands.check({ name: "U", language: "csharp", source: "A.cs::f", files: ["A.cs"] }).argv[2]!;
  const ci = pulseCsharp.ci!.steps.find(step => step.run.argv[2]?.includes("pulse-csharp-files"))!.run.argv[2]!;
  for (const script of [palcsSmoke.argv[2]!, check, ci]) {
    assert.ok(script.includes(palcsLines.join("\n")), "palcs is defined");
    assert.ok(script.indexOf('d="') < script.indexOf(palcsLines[0]!), "after d names the checkout");
    assert.doesNotMatch(script, /net10\.0\/palcs" -o/, "no script runs the launcher directly");
  }
  // The report tool's runPalcs takes the same way.
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  const saved = process.env.PDD_KIT_TOOLS_HOME;
  process.env.PDD_KIT_TOOLS_HOME = join(root, "tools");
  try {
    await writeFile(log, "");
    const ran = await runPalcs(checkout, ["A.cs"], join(root, "out2"), root, new AbortController().signal);
    assert.equal(ran.command.split(" ")[0], join(home, "dotnet"), ran.command);
    assert.equal((await readFile(log, "utf8")).trim(), `muxer ${dll} -o ${join(root, "out2")} A.cs`);
  } finally {
    if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME; else process.env.PDD_KIT_TOOLS_HOME = saved;
  }
});

test("dotnet --list-sdks is read whole: each SDK's version, and each line that isn't one", async () => {
  const { readDotnetSdks } = await import("../src/readers/dotnet-sdks.ts");
  assert.deepEqual(readDotnetSdks("10.0.404 [/usr/share/dotnet/sdk]\r\n10.0.405 [/home/u/.pdd-kit/tools/dotnet-sdk/10.0.405/sdk]\n\n"), { records: ["10.0.404", "10.0.405"], unread: [] });
  assert.deepEqual(readDotnetSdks("10.0.405 [/a b/sdk]\nNo .NET SDKs were found.\n"), { records: ["10.0.405"], unread: ['"No .NET SDKs were found." isn\'t an SDK\'s version and folder'] });
  assert.deepEqual(readDotnetSdks(""), { records: [], unread: [] });
});

test("a tools folder whose --list-sdks holds a line that isn't an SDK runs palcs as its own launcher, in the shell and in runPalcs alike", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-mixed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  // The listing holds the pinned SDK and one line the reader can't read.
  const muxer = (await readFile(join(home, "dotnet"), "utf8")).replace(`echo "10.0.405 [${home}/sdk]";`, `echo "10.0.405 [${home}/sdk]"; echo "A newer SDK is available.";`);
  await writeFile(join(home, "dotnet"), muxer);
  const { palcsLines } = await import("../src/backends/pulse-csharp/setup.ts");
  const env = { PATH: "/usr/bin:/bin", HOME: root, PDD_KIT_TOOLS_HOME: join(root, "tools") };
  await writeFile(log, "");
  const ran = spawnSync(posixSh, ["-c", [`d="${checkout}"`, ...palcsLines, `palcs -o "${join(root, "out")}" A.cs`].join("\n")], { cwd: root, env, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal((await readFile(log, "utf8")).trim(), `launcher -o ${join(root, "out")} A.cs`, "the shell");
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  const saved = process.env.PDD_KIT_TOOLS_HOME;
  process.env.PDD_KIT_TOOLS_HOME = join(root, "tools");
  try {
    await writeFile(log, "");
    await runPalcs(checkout, ["A.cs"], join(root, "out2"), root, new AbortController().signal);
    assert.equal((await readFile(log, "utf8")).trim(), `launcher -o ${join(root, "out2")} A.cs`, "runPalcs");
  } finally {
    if (saved === undefined) delete process.env.PDD_KIT_TOOLS_HOME; else process.env.PDD_KIT_TOOLS_HOME = saved;
  }
});

/**
 * A PATH folder for ocamlInstall's opam lines with no opam on it: the system's own programs they run, and a stand-in curl
 * that records what it was asked for in `<root>/log` and serves `<root>/served` as any address, a stand-in opam that
 * records its own calls there too. `run` runs ocamlInstall's script as the machine `system` names, in a home of its own
 * that `prepare` can lay out first, with the stand-in curl as the system's own unless `systemCurl` is set. Where that home holds `.race`, the stand-in
 * curl makes a folder named ~/.local/bin/opam while it downloads, as something else could after the lines looked. The
 * script's environment asks perl to load a module first (PERL5OPT, PERL5LIB) that leaves `<home>/perl-startup-ran`.
 */
async function opamStandIns(t: { after(fn: () => Promise<void>): void }) {
  const root = temporary("pdd-kit-opam-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  await mkdir(bin);
  for (const program of ["mktemp", "sha256sum", "shasum", "mkdir", "chmod", "mv", "rm", "cp", "grep"]) {
    const folder = (process.env.PATH ?? "").split(":").find(dir => dir.startsWith("/") && existsSync(join(dir, program)));
    if (folder !== undefined) await symlink(join(folder, program), join(bin, program));
  }
  const log = join(root, "log");
  const served = join(root, "served");
  await writeFile(served, `#!/bin/sh\necho "opam $*" >> "${log}"\n`);
  await writeFile(join(bin, "curl"), `#!/bin/sh\necho "curl $*" >> "${log}"\n[ ! -e "$HOME/.race" ] || mkdir "$HOME/.local/bin/opam"\nwhile [ "$#" -gt 1 ]; do [ "$1" = -o ] && exec cp "${served}" "$2"; shift; done\nexit 7\n`);
  await chmod(join(bin, "curl"), 0o755);
  await mkdir(join(root, "perl"));
  await writeFile(join(root, "perl", "Marker.pm"), 'package Marker; open(my $f, ">", "$ENV{HOME}/perl-startup-ran"); 1;\n');
  let homes = 0;
  const run = async (system: string, script = ocamlInstall.argv[2]!, prepare = async (_home: string) => {}, systemCurl = false) => {
    const home = join(root, `home-${homes++}`);
    await prepare(home);
    await rm(log, { force: true });
    const ran = spawnSync(posixSh, ["-c", (systemCurl ? script : script.replace("system_run curl ", "curl ")).replace(systemLine, `system='${system}'`)], { encoding: "utf8", env: { PATH: bin, HOME: home, PERL5OPT: "-MMarker", PERL5LIB: join(root, "perl") } });
    const opam = join(home, ".local", "bin", "opam");
    return { status: ran.status, stderr: ran.stderr, log: existsSync(log) ? await readFile(log, "utf8") : "", installed: existsSync(opam) && (await stat(opam)).isFile(), home };
  };
  return { run, servedSha256: createHash("sha256").update(await readFile(served)).digest("hex") };
}

test("ocamlInstall downloads opam's own build for the machine it runs on, and installs and runs it only when its SHA-256 is the one pdd-kit pins", { skip: skipOnWindows }, async t => {
  const { run, servedSha256 } = await opamStandIns(t);
  for (const [system, file] of [["Linux-x86_64", "opam-2.3.0-x86_64-linux"], ["Linux-aarch64", "opam-2.3.0-arm64-linux"], ["Darwin-x86_64", "opam-2.3.0-x86_64-macos"], ["Darwin-arm64", "opam-2.3.0-arm64-macos"]] as const) {
    const ran = await run(system);
    assert.match(ran.log, new RegExp(`^curl --disable --proto =https --tlsv1\\.2 -sSfL -o /\\S+/\\.local/bin/\\.opam\\.\\S+ https://github\\.com/ocaml/opam/releases/download/2\\.3\\.0/${file}\\n$`), system);
    assert.equal(ran.status, 1, system);
    assert.match(ran.stderr, new RegExp(`/${file} has SHA-256 ${servedSha256}, not the [0-9a-f]{64} pdd-kit pins, so it was not installed`), system);
    assert.equal(ran.installed, false, `${system}: a file with another SHA-256 isn't installed`);
    assert.deepEqual(await readdir(join(ran.home, ".local", "bin")), [], `${system}: and its download is gone`);
  }
  const pinned = await run("Linux-x86_64", ocamlInstall.argv[2]!.replaceAll(/pinned='[0-9a-f]{64}'/g, `pinned='${servedSha256}'`));
  assert.equal(pinned.status, 0, pinned.stderr);
  assert.equal(pinned.installed, true);
  assert.match(pinned.log, /^opam init --bare --yes --disable-sandboxing --no-setup$/m, "the opam it installed runs next");
  assert.equal(existsSync(join(pinned.home, "perl-startup-ran")), false, "perl ran none of the caller's startup code");
  const folder = await run("Linux-x86_64", ocamlInstall.argv[2]!.replaceAll(/pinned='[0-9a-f]{64}'/g, `pinned='${servedSha256}'`), home => mkdir(join(home, ".local", "bin", "opam"), { recursive: true }).then(() => {}));
  assert.equal(folder.status, 1);
  assert.match(folder.stderr, /\/\.local\/bin\/opam is a folder, so opam was not installed there/);
  assert.equal(folder.log, "", "a folder where opam goes stops it before anything is downloaded");
  assert.deepEqual(await readdir(join(folder.home, ".local", "bin", "opam")), [], "and nothing goes inside it");
  const race = await run("Linux-x86_64", ocamlInstall.argv[2]!.replaceAll(/pinned='[0-9a-f]{64}'/g, `pinned='${servedSha256}'`), home => mkdir(home, { recursive: true }).then(() => writeFile(join(home, ".race"), "")));
  assert.equal(race.status, 1, "a folder named opam that appears during the download stops the install");
  assert.match(race.stderr, /\/\.local\/bin\/opam: Is a directory, so opam was not installed there/);
  assert.deepEqual(await readdir(join(race.home, ".local", "bin", "opam")), [], "nothing goes inside it");
  assert.deepEqual(await readdir(join(race.home, ".local", "bin")), ["opam"], "and the download is gone");
});

test("ocamlInstall downloads opam with the system's own curl, never one PATH names", { skip: skipOnWindows }, async t => {
  const { run } = await opamStandIns(t);
  // The address is one curl refuses to fetch (`--proto '=https'`), so the system's curl fails without the network.
  const ran = await run("Linux-x86_64", ocamlInstall.argv[2]!.replaceAll(/url='https:[^']+'/g, "url='file:///nonexistent/opam'"), undefined, true);
  assert.notEqual(ran.status, 0);
  assert.equal(ran.log, "", "the curl on PATH never ran");
  assert.equal(ran.installed, false);
});

test("ocamlInstall stops before downloading anything on a machine opam has no build for, naming the machines it has one for", { skip: skipOnWindows }, async t => {
  const { run } = await opamStandIns(t);
  for (const system of ["Linux-x86_64-musl", "FreeBSD-amd64"]) {
    const ran = await run(system);
    assert.equal(ran.status, 1, system);
    assert.equal(ran.stderr.trim(), `opam 2.3.0 has no build for this machine (${system}), so nothing was installed: pdd-kit installs it on linux-x64 with glibc, linux-arm64 with glibc, darwin-x64, darwin-arm64. Install opam yourself, then run this again`);
    assert.equal(ran.log, "", `${system}: nothing was fetched`);
  }
});

test("with pal-csharp's F* at the pin already in the checkout's folder, as CI restores it from its cache, the install makes the checkout around it and needs no OCaml", { skip: skipOnWindows }, async t => {
  const root = temporary("pdd-kit-fstar-cache-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@invalid" };
  const git = (cwd: string, ...args: string[]) => {
    const ran = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
    assert.equal(ran.status, 0, ran.stderr);
    return ran.stdout.trim();
  };
  // pal-csharp's repository as a local one, whose pinned commit tracks a file in tools/ and ignores tools/fstar/.
  const origin = join(root, "origin");
  await mkdir(join(origin, "tools"), { recursive: true });
  await writeFile(join(origin, ".gitignore"), "tools/fstar/\n");
  await writeFile(join(origin, "tools", "fstar-source.txt"), "a pin\n");
  git(origin, "init", "-q");
  git(origin, "add", "-A");
  git(origin, "commit", "-q", "-m", "pin");
  const pin = git(origin, "rev-parse", "HEAD");
  // The project with only tools/fstar in the checkout's folder, as a cache restores it before the install.
  const project = join(root, "project");
  const fstar = join(project, palcsCheckout, "tools", "fstar");
  await mkdir(join(fstar, "bin"), { recursive: true });
  await writeFile(join(fstar, "bin", "fstar.exe"), "#!/bin/sh\n");
  await chmod(join(fstar, "bin", "fstar.exe"), 0o755);
  await writeFile(join(fstar, "version.txt"), `${palcsFStar.commit}\n`);
  // opam and make as stand-ins that record what they were asked. opam's environment sets FSTAR_SRC, as a switch's
  // setenv could; make records the FSTAR_SRC it was given.
  const bin = join(root, "bin");
  const log = join(root, "log");
  const makeEnv = join(root, "make-env");
  await mkdir(bin);
  for (const program of ["opam", "make"]) {
    await writeFile(join(bin, program), `#!/bin/sh\necho "${program} $*" >> "${log}"\n${program === "make" ? `echo "FSTAR_SRC=\${FSTAR_SRC-unset} GIT_DIR=\${GIT_DIR-unset}" >> "${makeEnv}"\n` : `[ "$1" != env ] || echo "FSTAR_SRC='${join(root, "elsewhere")}'; GIT_DIR='${join(root, "elsewhere", ".git")}'; PATH=\"planted:\$PATH\"; export FSTAR_SRC GIT_DIR PATH"\n`}`);
    await chmod(join(bin, program), 0o755);
  }
  const ocaml = spawnSync(posixSh, ["-c", ocamlInstall.argv[2]!], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin` } });
  assert.equal(ocaml.status, 0, ocaml.stderr);
  assert.equal(existsSync(log), false, "OCaml's install does nothing, and opam never runs");
  // palcsInstall's lines up to F*'s build and its check, with pal-csharp's address and pin the local repository's.
  const lines = palcsInstall.argv[2]!.split("\n");
  const script = lines.slice(0, lines.findIndex(line => line.includes('make -C "$d" -W tools/install-fstar.sh tools')) + 2).join("\n")
    .replaceAll("https://github.com/FStarLang/pal-csharp", origin).replaceAll(palcsPin.version, pin);
  const ran = spawnSync(posixSh, ["-c", script], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", FSTAR_SRC: join(root, "elsewhere"), CDPATH: "." } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(await readFile(makeEnv, "utf8"), "FSTAR_SRC=unset GIT_DIR=unset\n", "F* would build in the checkout's own tools/fstar-src, never one FSTAR_SRC names");
  assert.equal(git(join(project, palcsCheckout), "rev-parse", "HEAD"), pin, "the checkout is at the pin");
  assert.equal(await readFile(join(project, palcsCheckout, "tools", "fstar-source.txt"), "utf8"), "a pin\n");
  assert.equal(await readFile(join(fstar, "version.txt"), "utf8"), `${palcsFStar.commit}\n`, "around the F* the cache held");
  assert.deepEqual((await readFile(log, "utf8")).trim().split("\n"), ["make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools"], "make runs install-fstar.sh, which finds F* built; opam never runs");

  // What isn't F* built at the pin: another build's version.txt, as a stale cache or an older install can leave, or a
  // folder named fstar.exe beside the pinned version.txt. OCaml's install goes on, palcsInstall sets up opam and has make
  // run install-fstar.sh, which builds the pinned F*; when that leaves no pinned build, as the stand-in make doesn't, the
  // install stops before anything else is built.
  const notBuilt = async (lay: () => Promise<void>) => {
    await lay();
    await rm(log, { force: true });
    // OCaml's install up to its check, then an exit that shows it went on.
    const ocaml = spawnSync(posixSh, ["-c", `${ocamlInstall.argv[2]!.split("\n").slice(0, 4).join("\n")}\nexit 3`], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin` } });
    assert.equal(ocaml.status, 3, `OCaml's install goes on: ${ocaml.stderr}`);
    const ran = spawnSync(posixSh, ["-c", script], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
    assert.equal(ran.status, 1, ran.stderr);
    assert.match(ran.stderr, /pal-csharp's F\* in \.pdd-kit\/vendor\/pal-csharp\/tools\/fstar isn't the pinned build after make tools, so nothing more was installed/);
    assert.deepEqual((await readFile(log, "utf8")).trim().split("\n"), ["opam env --switch pal-csharp --set-switch", "make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools"]);
    assert.equal((await readFile(makeEnv, "utf8")).trim().split("\n").at(-1), "FSTAR_SRC=unset GIT_DIR=unset", "even after opam's environment set them");
  };
  // A link on the way to tools/fstar could take install-fstar.sh's writes out of the checkout: the install stops first.
  const outside = join(root, "outside");
  await rm(log, { force: true });
  await mkdir(outside);
  await rename(fstar, join(outside, "fstar"));
  await symlink(join(outside, "fstar"), fstar);
  const linked = spawnSync(posixSh, ["-c", script], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(linked.status, 1, linked.stderr);
  assert.match(linked.stderr, /\.pdd-kit\/vendor\/pal-csharp\/tools\/fstar is a link, so the install stopped before it wrote anything through it/);
  assert.equal(existsSync(log), false, "make never ran");
  await rm(fstar);
  await rename(join(outside, "fstar"), fstar);

  // Nor does git write through a checkout folder that is a link: the install stops before git init.
  const elsewhere = join(root, "elsewhere-project");
  const victim = join(root, "victim");
  await mkdir(join(elsewhere, ".pdd-kit", "vendor"), { recursive: true });
  await mkdir(victim);
  await writeFile(join(victim, "victim.txt"), "mine\n");
  await symlink(victim, join(elsewhere, palcsCheckout));
  const viaLink = spawnSync(posixSh, ["-c", script], { cwd: elsewhere, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(viaLink.status, 1, viaLink.stderr);
  assert.match(viaLink.stderr, /^\.pdd-kit\/vendor\/pal-csharp is a link, so the install stopped before it wrote anything through it$/m);
  assert.deepEqual(await readdir(victim), ["victim.txt"], "no .git and no checked-out file there");

  // Nor through a .git that is a file naming another repository: the install stops before git init.
  const gitfile = join(root, "gitfile-project");
  const other = join(root, "other-repository");
  await mkdir(join(gitfile, palcsCheckout), { recursive: true });
  git(root, "init", "-q", other);
  const config = await readFile(join(other, ".git", "config"), "utf8");
  await writeFile(join(gitfile, palcsCheckout, ".git"), `gitdir: ${join(other, ".git")}\n`);
  const viaGitfile = spawnSync(posixSh, ["-c", script], { cwd: gitfile, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(viaGitfile.status, 1, viaGitfile.stderr);
  assert.match(viaGitfile.stderr, /\.pdd-kit\/vendor\/pal-csharp\/\.git is not a folder, so the install stopped before git wrote through it/);
  assert.equal(await readFile(join(other, ".git", "config"), "utf8"), config, "the other repository has no remote added");

  // git's own variables naming another repository don't reach it: git writes the checkout's own .git.
  const envProject = join(root, "env-project");
  await mkdir(envProject);
  const viaEnv = spawnSync(posixSh, ["-c", script], { cwd: envProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_DIR: join(other, ".git"), GIT_WORK_TREE: other, GIT_COMMON_DIR: join(other, ".git") } });
  assert.match(viaEnv.stderr, /isn't the pinned build after make tools/, "it reaches F*'s build, which the stand-in make doesn't do");
  assert.equal(git(join(envProject, palcsCheckout), "rev-parse", "HEAD"), pin, "the checkout's own repository is at the pin");
  assert.equal(await readFile(join(other, ".git", "config"), "utf8"), config, "and the other repository is as it was");
  assert.deepEqual(await readdir(other), [".git"]);

  // A .git folder whose config names another work tree isn't the checkout's own repository: the install stops before git
  // writes to it.
  const worktreeProject = join(root, "worktree-project");
  const away = join(root, "away");
  await mkdir(join(worktreeProject, palcsCheckout), { recursive: true });
  await mkdir(away);
  git(join(worktreeProject, palcsCheckout), "init", "-q");
  git(join(worktreeProject, palcsCheckout), "config", "core.worktree", away);
  const viaWorktree = spawnSync(posixSh, ["-c", script], { cwd: worktreeProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(viaWorktree.status, 1, viaWorktree.stderr);
  assert.match(viaWorktree.stderr, /\.pdd-kit\/vendor\/pal-csharp is not a git repository of its own, so the install stopped before git wrote to it/);
  assert.deepEqual(await readdir(away), [], "nothing was checked out in the other work tree");
  assert.doesNotMatch(await readFile(join(worktreeProject, palcsCheckout, ".git", "config"), "utf8"), /remote/, "and no remote was added before the check");

  // The F* source repository install-fstar.sh would build in again must be its folder's own too: one whose config names
  // another work tree stops the install before make tools.
  const sourceProject = join(root, "source-project");
  const sourceAway = join(root, "source-away");
  await mkdir(sourceProject);
  await mkdir(sourceAway);
  const first = spawnSync(posixSh, ["-c", script], { cwd: sourceProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.match(first.stderr, /isn't the pinned build after make tools/, "the checkout is made, and the stand-in make builds no F*");
  const source = join(sourceProject, palcsCheckout, "tools", "fstar-src");
  await mkdir(source, { recursive: true });
  git(source, "init", "-q");
  git(source, "config", "core.worktree", sourceAway);
  await rm(log, { force: true });
  const viaSource = spawnSync(posixSh, ["-c", script], { cwd: sourceProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(viaSource.status, 1, viaSource.stderr);
  assert.match(viaSource.stderr, /\.pdd-kit\/vendor\/pal-csharp\/tools\/fstar-src is not a git repository of its own, so the install stopped before git wrote to it/);
  assert.doesNotMatch(await readFile(log, "utf8"), /^make /m, "make never ran");

  // The F* source repository is checked with the git of PATH's absolute folders, as F*'s build runs it: a git in a
  // relative folder that opam's environment put first on PATH never runs.
  const plantedProject = join(root, "planted-project");
  await mkdir(join(plantedProject, "planted"), { recursive: true });
  await writeFile(join(plantedProject, "planted", "git"), `#!/bin/sh\necho planted > "${join(root, "planted-git-ran")}"\nexit 1\n`);
  await chmod(join(plantedProject, "planted", "git"), 0o755);
  spawnSync(posixSh, ["-c", script], { cwd: plantedProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  await mkdir(join(plantedProject, palcsCheckout, "tools", "fstar-src"), { recursive: true });
  git(join(plantedProject, palcsCheckout, "tools", "fstar-src"), "init", "-q");
  const viaPlanted = spawnSync(posixSh, ["-c", script], { cwd: plantedProject, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.match(viaPlanted.stderr, /isn't the pinned build after make tools/, "the F* source repository passes the check, and make runs");
  assert.equal(existsSync(join(root, "planted-git-ran")), false, "the git opam's environment put first on PATH never ran");

  await notBuilt(() => writeFile(join(fstar, "version.txt"), "an older build\n"));
  await notBuilt(async () => {
    await writeFile(join(fstar, "version.txt"), `${palcsFStar.commit}\n`);
    await rm(join(fstar, "bin", "fstar.exe"));
    await mkdir(join(fstar, "bin", "fstar.exe"));
  });
});
