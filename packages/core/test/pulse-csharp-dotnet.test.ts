import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { absolutePathLines } from "../src/backends/path-program.ts";
import { dotnetEnv, dotnetProgram, dotnetSdk, dotnetSdkHome, projectSdk } from "../src/backends/pulse-csharp/dotnet.ts";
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
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"/.test(line) ? ":"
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-folder-")));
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
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-folder-")));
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
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-home-")));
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-folder-")));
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
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-palcs-runtime-")));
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
  const root = await realpath(await mkdtemp(join(tmpdir(), "pdd-kit-palcs-mixed-")));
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
