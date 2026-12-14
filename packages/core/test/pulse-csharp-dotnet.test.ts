import { home, setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { absolutePathLines } from "../src/backends/path-program.ts";
import { dotnetEnv, dotnetProgram, dotnetSdk, dotnetSdkHome, projectSdk } from "../src/backends/pulse-csharp/dotnet.ts";
import { dotnetInstall, ocamlInstall, palcsCheckout, palcsFStar, palcsInstall, palcsPin, palcsSdkPin, palcsSmoke, sdkGlobalJson, sdkInstalledMark } from "../src/backends/pulse-csharp/setup.ts";
import { posixSh } from "../src/backends/sh.ts";
import { systemLine } from "../src/backends/system.ts";
import { csharpProjectFiles, releaseBuild } from "../src/backends/pulse-csharp/trust.ts";

const skipOnWindows = process.platform === "win32" ? "the stand-in dotnet is a shell script" : false;

/**
 * palcsInstall's lines with macOS's Homebrew step (macos_build_tools) left out: a test of the rest stands in for make,
 * and runs on a Mac too, whose PATH there names no brew.
 */
const palcsInstallLines = () => palcsInstall.argv[2]!.split("\n").map(line => (line.includes("macos_build_tools ;;") ? ":" : line));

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
  // The hint names the folder as the shell word pdd-setup installs into, never quoted again.
  await assert.rejects(dotnetSdk({ ...process.env, PATH: `${bin}/../bin`, FAKE_SDK: "10.0.300" }), /\.NET SDK 10\.0\.405 exactly.*runs SDK 10\.0\.300.*pdd-setup does: it unpacks Microsoft's archive of that SDK, .* into "\$\{PDD_KIT_TOOLS_HOME:-\$HOME\/\.pdd-kit\/tools\}\/dotnet-sdk\/10\.0\.405", the folder/);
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
  const script = palcsInstallLines().map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^\[ "\$\{z3_sum|^git_own/.test(line) ? ":"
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

test("CI discovers the exact upstream NuGet ID and still recognizes private Pal.Annotations packages", { skip: skipOnWindows }, async t => {
  const { root, bin } = await standIn(t);
  const files = (id: string) => withStandIn(bin, { Items: { Compile: [{ Identity: "Unit.cs" }], PackageReference: [{ Identity: id }] } }, () => csharpProjectFiles("Unit.csproj", root));
  for (const id of ["FStarLang.PalCSharp.Annotations", "fstarlang.palcsharp.annotations", "Pal.Annotations", "Private.Pal.Annotations"]) {
    assert.deepEqual(await files(id), [join(root, "Unit.cs")], id);
  }
  assert.deepEqual(await files("FStarLang.PalCSharp.Annotations.Tests"), []);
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
    `printf '%s|%s|%s|%s|%s|%s|%s\\n' "$*" "$(pwd)" "\${DOTNET_ROOT:-}" "\${DOTNET_CLI_TELEMETRY_OPTOUT:-}" "\${DOTNET_SKIP_FIRST_TIME_EXPERIENCE:-}" "\${DOTNET_CLI_HOME:-}" "\${DOTNET_NOLOGO:-}" >> "${log}"`,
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
  assert.match(script, /^system_run tar -xzf "\$archive" -C "\$staging" \|\| /m);
});

/** A .tar.gz at `archive` of the files in `folder`, as Microsoft's archive of the SDK holds the SDK. */
function tarGz(folder: string, archive: string) {
  const ran = spawnSync("tar", ["-czf", archive, "-C", folder, "."], { encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
}

/** A curl in `bin` that writes `served` where its -o names, as Microsoft's servers serve the SDK, and logs each address to `<served>.fetched`. */
async function serveFromCurl(bin: string, served: string) {
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "curl"), `#!/bin/sh\nfor arg in "$@"; do case "$arg" in https://*) echo "$arg" >> "${served}.fetched";; esac; done\nwhile [ "$#" -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done\ncp "${served}" "$out"\n`);
  await chmod(join(bin, "curl"), 0o755);
}

/** dotnetInstall's argv with `served`'s SHA-256 in place of the one pdd-kit pins for each platform's archive of the SDK. */
async function installServing(served: string): Promise<string[]> {
  const digest = createHash("sha256").update(await readFile(served)).digest("hex");
  const script = Object.values(palcsSdkPin.archives).reduce((text, archive) => text.replaceAll(archive.sha256, digest), dotnetInstall.argv[2]!);
  return [dotnetInstall.argv[0]!, dotnetInstall.argv[1]!, script];
}

test("setup unpacks Microsoft's archive of the SDK only when its SHA-256 is the one pdd-kit pins for the machine", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  await mkdir(bin);
  // A dotnet with no SDK first on PATH, and a curl that serves an archive that isn't the pinned one.
  await writeFile(join(bin, "dotnet"), "#!/bin/sh\nexit 1\n");
  await chmod(join(bin, "dotnet"), 0o755);
  const content = join(root, "content");
  await mkdir(content);
  await writeFile(join(content, "unpacked"), "");
  const served = join(root, "served.tar.gz");
  tarGz(content, served);
  await serveFromCurl(bin, served);
  const tools = join(root, "tools");
  const ran = spawnSync(dotnetInstall.argv[0]!, dotnetInstall.argv.slice(1), { cwd: root, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools }, encoding: "utf8" });
  assert.equal(ran.status, 1, ran.stderr);
  assert.match(ran.stderr, /^https:\/\/builds\.dotnet\.microsoft\.com\/dotnet\/Sdk\/10\.0\.405\/dotnet-sdk-10\.0\.405-(linux|osx)-(x64|arm64)\.tar\.gz has SHA-256 [0-9a-f]{64}, not the [0-9a-f]{64} pdd-kit pins, so the \.NET SDK was not installed$/m);
  assert.equal(existsSync(join(tools, "dotnet-sdk", "10.0.405", "unpacked")), false, "nothing was unpacked");
  // The same archive, as the pinned one, is unpacked into the pinned folder.
  const argv = await installServing(served);
  const pinned = spawnSync(argv[0]!, argv.slice(1), { cwd: root, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools }, encoding: "utf8" });
  assert.equal(pinned.status, 0, pinned.stderr);
  assert.ok(existsSync(join(tools, "dotnet-sdk", "10.0.405", "unpacked")));
});

test("setup installs the pinned SDK into the tools folder even where the system's dotnet has it, since palcs runs only on the tools folder's", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-system-sdk-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const log = join(root, "log");
  const bin = await systemDotnet(root, log);
  const content = join(root, "content");
  await mkdir(content);
  await writeFile(join(content, "unpacked"), "");
  const served = join(root, "served.tar.gz");
  tarGz(content, served);
  await serveFromCurl(bin, served);
  const tools = join(root, "tools");
  const argv = await installServing(served);
  const ran = spawnSync(argv[0]!, argv.slice(1), { cwd: root, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools }, encoding: "utf8" });
  assert.equal(ran.status, 0, ran.stderr);
  assert.ok(existsSync(join(tools, "dotnet-sdk", "10.0.405", "unpacked")), "the archive was unpacked into the tools folder");
  assert.equal(existsSync(log) ? (await readFile(log, "utf8")).trim() : "", "", "the system's dotnet wasn't asked");
});

test("an unpacking that fails leaves nothing in the pinned folder and the next setup unpacks the archive whole; a folder an earlier install left unfinished is installed again", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-unpack-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = join(root, "tools");
  const home = join(tools, "dotnet-sdk", "10.0.405");
  const log = join(root, "log");
  const bin = join(root, "bin");
  // The system's dotnet lacks the pinned SDK. The archive holds a dotnet with it, then a file large enough that an
  // archive cut short fails after that dotnet is out.
  await sdkStandIn(join(bin, "dotnet"), "10.0.404", log);
  const content = join(root, "content");
  await sdkStandIn(join(content, "dotnet"), "10.0.405", log);
  await writeFile(join(content, "zz-rest"), randomBytes(1 << 20));
  const whole = join(root, "whole.tar.gz");
  tarGz(content, whole);
  const bytes = await readFile(whole);
  const served = join(root, "served.tar.gz");
  await serveFromCurl(bin, served);
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  const install = async () => {
    const argv = await installServing(served);
    return spawnSync(argv[0]!, argv.slice(1), { cwd: root, env, encoding: "utf8" });
  };
  const fetched = async () => existsSync(`${served}.fetched`) ? (await readFile(`${served}.fetched`, "utf8")).trim().split("\n").length : 0;
  await writeFile(served, bytes.subarray(0, bytes.length - 4096));
  const cut = await install();
  assert.notEqual(cut.status, 0, "an archive that can't be unpacked whole stops the install");
  assert.equal(existsSync(home), false, "and leaves nothing in the pinned folder");
  await writeFile(served, bytes);
  const again = await install();
  assert.equal(again.status, 0, again.stderr);
  assert.ok(existsSync(join(home, "dotnet")) && existsSync(join(home, "zz-rest")), "the next setup unpacks it whole");
  assert.deepEqual(await readdir(join(tools, "dotnet-sdk")), ["10.0.405"], "and leaves no staging folder");
  // A folder an earlier install left unfinished, where the dotnet that's there already lists the pinned SDK.
  await rm(home, { recursive: true });
  await sdkStandIn(join(home, "dotnet"), "10.0.405", log);
  const before = await fetched();
  const finished = await install();
  assert.equal(finished.status, 0, finished.stderr);
  assert.equal(await fetched(), before + 1, "the archive is downloaded again");
  assert.ok(existsSync(join(home, "zz-rest")), "and unpacked whole");
});

test("make tools gets Z3 only as pdd-kit pins it: a Z3 file whose SHA-256 isn't the pinned one is removed before anything unpacks it, one pdd-kit doesn't pin isn't fetched, and any other address goes to curl as it is", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-z3-curl-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "project", ".pdd-kit", "vendor", "pal-csharp", ".git"), { recursive: true });
  const bin = join(root, "bin");
  await mkdir(bin);
  const served = join(root, "served");
  await writeFile(served, "a Z3 archive\n");
  const log = join(root, "log");
  // curl serves `served` for any address and logs it; make stands in for F*'s get_fstar_z3.sh: it downloads $FETCH and
  // logs what it got, and whether the file is still there.
  await writeFile(join(bin, "curl"), `#!/bin/sh\nfor arg in "$@"; do case "$arg" in https://*) echo "curl $arg" >> "${log}";; esac; done\nwhile [ "$#" -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done\ncp "${served}" "$out"\n`);
  await writeFile(join(bin, "make"), `#!/bin/sh\ncd "${root}" && rm -f fetched\nif curl -fsSL --retry 5 --retry-delay 2 --retry-all-errors "$FETCH" -o fetched; then echo "got $(cat fetched)" >> "${log}"; else echo refused >> "${log}"; fi\n[ ! -e fetched ] || echo kept >> "${log}"\n`);
  for (const program of ["curl", "make"]) await chmod(join(bin, program), 0o755);
  // palcsInstall's lines up to make tools, with git and opam's environment stood in for.
  const lines = palcsInstallLines();
  const upToMake = lines.slice(0, lines.findIndex(line => line.includes('make -C "$d" -W tools/install-fstar.sh tools')) + 1)
    .map(line => /^git |^\[ -d "\$d\/\.git" \]|^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  const pinned = palcsFStar.z3Downloads[0]!;
  const run = async (fetch: string, script = upToMake) => {
    await rm(log, { force: true });
    const ran = spawnSync(posixSh, ["-c", script], { cwd: join(root, "project"), env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, FETCH: fetch }, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
    return { log: (await readFile(log, "utf8")).trim().split("\n"), stderr: ran.stderr };
  };
  const tampered = await run(pinned.url);
  assert.deepEqual(tampered.log, [`curl ${pinned.url}`, "refused"], "a pinned Z3 file with other bytes is removed");
  assert.match(tampered.stderr, new RegExp(`^${pinned.url.replaceAll(".", "\\.")} has SHA-256 [0-9a-f]{64}, not the ${pinned.sha256} pdd-kit pins, so it was removed before anything unpacked it$`, "m"));
  const digest = createHash("sha256").update(await readFile(served)).digest("hex");
  assert.deepEqual((await run(pinned.url, upToMake.replaceAll(pinned.sha256, digest))).log, [`curl ${pinned.url}`, "got a Z3 archive", "kept"], "the pinned bytes are kept");
  const unpinned = await run("https://github.com/Z3Prover/z3/releases/download/z3-9.9.9/z3-9.9.9-x64-glibc-2.39.zip");
  assert.deepEqual(unpinned.log, ["refused"], "a Z3 file pdd-kit doesn't pin is never fetched");
  assert.match(unpinned.stderr, /z3-9\.9\.9-x64-glibc-2\.39\.zip is a Z3 file pdd-kit doesn't pin, so it wasn't downloaded/);
  assert.deepEqual((await run("https://opam.ocaml.org/cache/x.tar.gz")).log, ["curl https://opam.ocaml.org/cache/x.tar.gz", "got a Z3 archive", "kept"], "any other address goes to curl as it is");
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
  // curl serves Microsoft's archive of the SDK, which holds a dotnet with the pinned SDK.
  await sdkStandIn(join(root, "content", "dotnet"), "10.0.405", log);
  const served = join(root, "served.tar.gz");
  tarGz(join(root, "content"), served);
  await serveFromCurl(bin, served);
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  const argv = await installServing(served);
  const install = async () => {
    const { spawnSync } = await import("node:child_process");
    const ran = spawnSync(argv[0]!, argv.slice(1), { cwd: root, env, encoding: "utf8" });
    assert.equal(ran.status, 0, ran.stderr);
  };
  await install();
  assert.equal((await readFile(`${served}.fetched`, "utf8")).trim().split("\n").length, 1, "the archive is downloaded once");
  assert.ok(existsSync(pinned), "and unpacked into the tools folder");
  // A second setup finds it there and downloads nothing.
  await install();
  assert.equal((await readFile(`${served}.fetched`, "utf8")).trim().split("\n").length, 1, "nothing is installed twice");

  // palcs's build runs the pinned folder's dotnet, with DOTNET_ROOT on that folder, never the system's.
  const project = join(root, "project");
  const checkout = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(checkout, ".git"), { recursive: true });
  const script = palcsInstallLines().map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^\[ "\$\{z3_sum|^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  await writeFile(log, "");
  const { spawnSync } = await import("node:child_process");
  const built = spawnSync(posixSh, ["-c", script], { cwd: project, env, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  const runs = (await readFile(log, "utf8")).trim().split("\n");
  const home = join(tools, "dotnet-sdk", "10.0.405");
  // Its CLI keeps its own state (first-run setup, NuGet's packages) in a folder inside that one, whatever HOME is.
  assert.deepEqual(runs.filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|${home}|1|1|${home}/cli-home|1`], runs.join("\n"));
  assert.ok(!runs.some(line => line.startsWith("build ") && !line.includes(home)), "the system's dotnet builds nothing");

  // pdd-kit's own projects take the same dotnet, with the same environment.
  assert.equal(dotnetSdkHome(env), home);
  assert.equal(await dotnetSdk(env), pinned);
  assert.deepEqual(dotnetEnv(pinned, env), { DOTNET_ROOT: home, DOTNET_CLI_HOME: join(home, "cli-home"), DOTNET_NOLOGO: "1", DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1" });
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
  const script = palcsInstallLines().map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^\[ "\$\{z3_sum|^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  await writeFile(log, "");
  const { spawnSync } = await import("node:child_process");
  const built = spawnSync(posixSh, ["-c", script], { cwd: project, env, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual((await readFile(log, "utf8")).trim().split("\n").filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|||||`]);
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
  // A home of the test's own, which Node's homedir() reads too, so the default is one folder for both.
  const userHome = home();
  setVariables(t, { HOME: userHome, USERPROFILE: userHome });
  // A link whose `..` leads elsewhere than its name's: link -> deep/inner, so link/.. is deep to the system and root to
  // Node's path.resolve. Both pick by the name, never by following the link.
  await mkdir(join(root, "deep", "inner"), { recursive: true });
  const { symlink } = await import("node:fs/promises");
  await symlink(join(root, "deep", "inner"), join(root, "link"));
  const cases: [string, NodeJS.ProcessEnv][] = [
    ["padded", { HOME: userHome, PDD_KIT_TOOLS_HOME: `  ${join(root, "tools")}\t ` }],
    ["blank", { HOME: userHome, PDD_KIT_TOOLS_HOME: " \t " }],
    ["unset", { HOME: userHome }],
    ["relative", { HOME: userHome, PDD_KIT_TOOLS_HOME: "tools" }],
    ["a link before ..", { HOME: userHome, PDD_KIT_TOOLS_HOME: `${root}/link/../tools` }],
    ["relative . and .. and //", { HOME: userHome, PDD_KIT_TOOLS_HOME: "./a//b/../tools/." }],
    ["relative .. above the folder", { HOME: userHome, PDD_KIT_TOOLS_HOME: "../tools" }],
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
  assert.equal(dotnetSdkHome(cases[1]![1]), join(userHome, ".pdd-kit", "tools", "dotnet-sdk", "10.0.405"), "a blank override is the default");
  assert.equal(dotnetSdkHome(cases[0]![1]), join(root, "tools", "dotnet-sdk", "10.0.405"), "a padded override is the folder it names");
});

test("a tools folder's dotnet whose --list-sdks fails, or lists the pinned SDK only outside its own DOTNET_ROOT, is neither taken nor counted as installed", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-dotnet-folder-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = join(root, "tools");
  const home = join(tools, "dotnet-sdk", "10.0.405");
  const log = join(root, "log");
  // The system's dotnet lacks the pinned SDK, and curl serves an archive that holds only a file named installed.
  await sdkStandIn(join(root, "bin", "dotnet"), "10.0.404", log);
  await mkdir(join(root, "content"));
  await writeFile(join(root, "content", "installed"), "");
  const served = join(root, "served.tar.gz");
  tarGz(join(root, "content"), served);
  await serveFromCurl(join(root, "bin"), served);
  const argv = await installServing(served);
  const env = { PATH: `${join(root, "bin")}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: tools };
  const project = join(root, "project");
  const checkout = join(project, ".pdd-kit", "vendor", "pal-csharp");
  await mkdir(join(checkout, ".git"), { recursive: true });
  const build = palcsInstallLines().map(line =>
    /^git |^\[ -d "\$d\/\.git" \]|make -C "\$d"|^fstar_built \|\||^\[ "\$\{z3_sum|^git_own|^eval "\$\(opam env/.test(line) ? ":" : line).join("\n");
  for (const [what, body] of [
    ["exits 1 after listing it", `echo "10.0.405 [${home}/sdk]"; exit 1`],
    ["lists it only under another DOTNET_ROOT", `[ "\${DOTNET_ROOT:-}" = "${home}" ] && { echo "10.0.404 [${home}/sdk]"; exit 0; }; echo "10.0.405 [${home}/sdk]"`],
    ["lists it beside a line that isn't an SDK", `echo "10.0.405 [${home}/sdk]"; echo "A newer SDK is available."`],
  ] as const) {
    await mkdir(home, { recursive: true });
    await writeFile(join(home, "dotnet"), `#!/bin/sh\n[ "$1" = --list-sdks ] || exit 2\n${body}\n`);
    await chmod(join(home, "dotnet"), 0o755);
    await rm(join(home, "installed"), { force: true });
    const installed = spawnSync(argv[0]!, argv.slice(1), { cwd: root, env, encoding: "utf8" });
    assert.equal(installed.status, 0, `${what}: ${installed.stderr}`);
    assert.ok(existsSync(join(home, "installed")), `${what}: setup doesn't count the tools folder's SDK as installed`);
    await writeFile(log, "");
    const built = spawnSync(posixSh, ["-c", build], { cwd: project, env, encoding: "utf8" });
    assert.equal(built.status, 0, `${what}: ${built.stderr}`);
    assert.deepEqual((await readFile(log, "utf8")).trim().split("\n").filter(line => line.startsWith("build ")), [`build Pal.slnx|${checkout}|||||`], `${what}: palcs builds with PATH's dotnet`);
    await assert.rejects(dotnetSdk(env), new RegExp(`${join(root, "bin", "dotnet").replaceAll("/", "\\/")}, under a global\\.json that pins it, runs SDK 10\\.0\\.404`), what);
  }
});

/**
 * A pal-csharp checkout whose palcs launcher, and the palcs.dll the tools folder's dotnet runs, each log how they ran
 * (the dotnet with the DOTNET_ROOT it got) and write an empty diagnostics.json into the folder after -o.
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
    `echo "muxer $* root=\${DOTNET_ROOT:-} cli=\${DOTNET_CLI_HOME:-} nologo=\${DOTNET_NOLOGO:-}" >> "${log}"`,
    "shift",
    writeOut,
    "",
  ].join("\n"));
  await chmod(join(home, "dotnet"), 0o755);
  await writeFile(join(home, sdkInstalledMark), "");
  return { checkout, log, home };
}

/**
 * palcs as `palcsLines` defines it, run on A.cs in `root` under `env`, with a stand-in dotnet first on `env`'s PATH that
 * has the pinned SDK and logs any run, as a system's own .NET would: its exit status, what it printed on stderr, and the
 * log of what ran.
 */
async function shellPalcs(root: string, checkout: string, log: string, env: NodeJS.ProcessEnv) {
  const { palcsLines } = await import("../src/backends/pulse-csharp/setup.ts");
  await writeFile(log, "");
  const ran = spawnSync(posixSh, ["-c", [`d="${checkout}"`, ...palcsLines, `palcs -o "${join(root, "out")}" A.cs`].join("\n")], { cwd: root, env, encoding: "utf8" });
  return { status: ran.status, stderr: ran.stderr, log: (await readFile(log, "utf8")).trim() };
}

/** A folder holding a stand-in for the system's dotnet, which lists the pinned SDK and logs each run to `log`. */
async function systemDotnet(root: string, log: string) {
  const bin = join(root, "system-bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "dotnet"), `#!/bin/sh\necho "system dotnet $*" >> "${log}"\n[ "$1" = --list-sdks ] && echo "10.0.405 [${bin}/sdk]"\nexit 0\n`);
  await chmod(join(bin, "dotnet"), 0o755);
  return bin;
}

test("palcs runs only as palcs.dll under the tools folder's dotnet, with DOTNET_ROOT on that folder and its CLI's home inside it, in setup's smoke, check, prove, CI and the report tool; without the pinned SDK there it refuses, and runs neither its own launcher nor the system's dotnet", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-runtime-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  const dll = join(checkout, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs.dll");
  const { palcsLines } = await import("../src/backends/pulse-csharp/setup.ts");
  const { pulseCsharp } = await import("../src/backends/pulse-csharp/index.ts");
  const env = { PATH: `${await systemDotnet(root, log)}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: join(root, "tools") };
  const pinned = await shellPalcs(root, checkout, log, env);
  assert.equal(pinned.status, 0, pinned.stderr);
  assert.equal(pinned.log, `muxer ${dll} -o ${join(root, "out")} A.cs root=${home} cli=${home}/cli-home nologo=1`);
  // No SDK in the tools folder, or one an install left unfinished, with no mark, whatever its dotnet lists: palcs
  // refuses with 127, as a program that can't run, naming the SDK and the folder it runs only from.
  const refusal = (folder: string) => new RegExp(`^palcs runs only on \\.NET SDK 10\\.0\\.405 in ${folder.replaceAll("/", "\\/")}, and that folder doesn't have it: run pdd-setup, which installs it there$`, "m");
  const none = await shellPalcs(root, checkout, log, { ...env, PDD_KIT_TOOLS_HOME: join(root, "no-tools") });
  assert.equal(none.status, 127, none.stderr);
  assert.match(none.stderr, refusal(join(root, "no-tools", "dotnet-sdk", "10.0.405")));
  assert.equal(none.log, "", "nothing ran");
  await rm(join(home, sdkInstalledMark));
  const unfinished = await shellPalcs(root, checkout, log, env);
  assert.equal(unfinished.status, 127, unfinished.stderr);
  assert.match(unfinished.stderr, refusal(home));
  assert.equal(unfinished.log, "", "nothing ran");
  // Every script that runs palcs defines it this way, after the checkout is named.
  const check = pulseCsharp.commands.check({ name: "U", language: "csharp", source: "A.cs::f", files: ["A.cs"] }).argv[2]!;
  const ci = pulseCsharp.ci!.steps.find(step => step.run.argv[2]?.includes("pulse-csharp-files"))!.run.argv[2]!;
  for (const script of [palcsSmoke.argv[2]!, check, ci]) {
    assert.ok(script.includes(palcsLines.join("\n")), "palcs is defined");
    assert.ok(script.indexOf('d="') < script.indexOf(palcsLines[0]!), "after d names the checkout");
    assert.doesNotMatch(script, /net10\.0\/palcs" -o/, "no script runs the launcher directly");
  }
  // The report tool's runPalcs takes the same way. This session is offline, so where the tools folder has no finished
  // SDK it installs nothing and stops, naming the SDK.
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  setVariables(t, { PATH: env.PATH, PDD_KIT_TOOLS_HOME: env.PDD_KIT_TOOLS_HOME });
  await writeFile(log, "");
  await assert.rejects(runPalcs(checkout, ["A.cs"], join(root, "out2"), root, new AbortController().signal), {
    name: "ToolInstallStop", tool: "dotnet-sdk", version: "10.0.405",
    message: `palcs runs only on .NET SDK 10.0.405 in ${home}, which doesn't have it, and this session is offline (ATOMIC_OFFLINE or PI_OFFLINE is set), so pdd-kit downloads nothing: install it with pdd-setup, or run online.`,
  });
  assert.equal((await readFile(log, "utf8")).trim(), "", "nothing ran");
  await writeFile(join(home, sdkInstalledMark), "");
  await writeFile(log, "");
  const ran = await runPalcs(checkout, ["A.cs"], join(root, "out2"), root, new AbortController().signal);
  assert.equal(ran.command.split(" ")[0], join(home, "dotnet"), ran.command);
  assert.equal((await readFile(log, "utf8")).trim(), `muxer ${dll} -o ${join(root, "out2")} A.cs root=${home} cli=${home}/cli-home nologo=1`);
});

test("dotnet --list-sdks is read whole: each SDK's version, and each line that isn't one", async () => {
  const { readDotnetSdks } = await import("../src/readers/dotnet-sdks.ts");
  assert.deepEqual(readDotnetSdks("10.0.404 [/usr/share/dotnet/sdk]\r\n10.0.405 [/home/u/.pdd-kit/tools/dotnet-sdk/10.0.405/sdk]\n\n"), { records: ["10.0.404", "10.0.405"], unread: [] });
  assert.deepEqual(readDotnetSdks("10.0.405 [/a b/sdk]\nNo .NET SDKs were found.\n"), { records: ["10.0.405"], unread: ['"No .NET SDKs were found." isn\'t an SDK\'s version and folder'] });
  assert.deepEqual(readDotnetSdks(""), { records: [], unread: [] });
});

test("a tools folder whose --list-sdks holds a line that isn't an SDK doesn't run palcs, in the shell and in runPalcs alike", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-mixed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  // The listing holds the pinned SDK and one line the reader can't read.
  const muxer = (await readFile(join(home, "dotnet"), "utf8")).replace(`echo "10.0.405 [${home}/sdk]";`, `echo "10.0.405 [${home}/sdk]"; echo "A newer SDK is available.";`);
  await writeFile(join(home, "dotnet"), muxer);
  const env = { PATH: `${await systemDotnet(root, log)}:/usr/bin:/bin`, HOME: root, PDD_KIT_TOOLS_HOME: join(root, "tools") };
  const shell = await shellPalcs(root, checkout, log, env);
  assert.equal(shell.status, 127, shell.stderr);
  assert.match(shell.stderr, /^palcs runs only on \.NET SDK 10\.0\.405 in /m);
  assert.equal(shell.log, "", "the shell runs nothing");
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  setVariables(t, { PATH: env.PATH, PDD_KIT_TOOLS_HOME: env.PDD_KIT_TOOLS_HOME });
  await writeFile(log, "");
  await assert.rejects(runPalcs(checkout, ["A.cs"], join(root, "out2"), root, new AbortController().signal), { name: "ToolInstallStop", tool: "dotnet-sdk", version: "10.0.405" });
  assert.equal((await readFile(log, "utf8")).trim(), "", "runPalcs runs nothing");
});

test("where the tools folder has no pinned SDK, runPalcs installs it there as setup does, and when that fails it stops, naming the SDK, its version and the failure, having run neither palcs's launcher nor the system's dotnet", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-install-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  // An empty folder where the SDK goes, a system dotnet that has the SDK, and a curl that can't reach Microsoft's servers.
  await rm(home, { recursive: true });
  await mkdir(home);
  const bin = await systemDotnet(root, log);
  await writeFile(join(bin, "curl"), `#!/bin/sh\necho "curl $*" >> "${log}"\necho "curl: (6) Could not resolve host: builds.dotnet.microsoft.com" >&2\nexit 6\n`);
  await chmod(join(bin, "curl"), 0o755);
  setVariables(t, { PATH: `${bin}:/usr/bin:/bin`, PDD_KIT_TOOLS_HOME: join(root, "tools"), ATOMIC_OFFLINE: undefined, PI_OFFLINE: undefined });
  await writeFile(log, "");
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  await assert.rejects(runPalcs(checkout, ["A.cs"], join(root, "out"), root, new AbortController().signal), (error: Error & { tool?: string; version?: string }) => {
    assert.equal(error.name, "ToolInstallStop");
    assert.equal(error.tool, "dotnet-sdk");
    assert.equal(error.version, "10.0.405");
    assert.match(error.message, new RegExp(`^palcs runs only on \\.NET SDK 10\\.0\\.405 in ${home.replaceAll("/", "\\/")}, which doesn't have it, and installing it there failed: `));
    assert.match(error.message, /curl: \(6\) Could not resolve host: builds\.dotnet\.microsoft\.com/);
    assert.match(error.message, /Its install downloads from builds\.dotnet\.microsoft\.com: when a network or sandbox blocks them, allow them/);
    return true;
  });
  const ran = (await readFile(log, "utf8")).trim().split("\n");
  assert.equal(ran.length, 1, ran.join("\n"));
  assert.match(ran[0]!, /^curl -fsSL https:\/\/builds\.dotnet\.microsoft\.com\/dotnet\/Sdk\/10\.0\.405\/dotnet-sdk-10\.0\.405-(linux|osx)-(x64|arm64)\.tar\.gz -o /, "setup's own install ran, and only its download");
  assert.equal(existsSync(join(home, sdkInstalledMark)), false);
});

test("every run of the pinned SDK's dotnet gets TMPDIR as that folder's real path, since .NET opens it refusing a link, as NuGet's restore does on macOS", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-tmpdir-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log, home } = await palcsStandIns(root);
  const real = join(root, "tmp-real");
  const link = join(root, "tmp-link");
  await mkdir(real);
  await symlink(real, link);
  await writeFile(join(home, "dotnet"), `#!/bin/sh\n[ "$1" = --list-sdks ] && { echo "10.0.405 [${home}/sdk]"; exit 0; }\necho "tmp=$TMPDIR" >> "${log}"\n`);
  const tools = join(root, "tools");
  assert.equal(dotnetEnv(join(home, "dotnet"), { PDD_KIT_TOOLS_HOME: tools, TMPDIR: link }).TMPDIR, real, "pdd-kit's own runs");
  assert.equal(dotnetEnv(join(root, "bin", "dotnet"), { PDD_KIT_TOOLS_HOME: tools, TMPDIR: link }).TMPDIR, undefined, "a dotnet from PATH runs with the environment as it is");
  const shell = await shellPalcs(root, checkout, log, { PATH: "/usr/bin:/bin", HOME: root, PDD_KIT_TOOLS_HOME: tools, TMPDIR: link });
  assert.equal(shell.status, 0, shell.stderr);
  assert.equal(shell.log, `tmp=${real}`, "palcs() in setup's smoke, check, prove and CI");
});

test("runPalcs installs the SDK into the tools folder it then looks in: a relative PDD_KIT_TOOLS_HOME is read from where pdd-kit runs, never from the folder palcs runs in", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-relative-tools-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { checkout, log } = await palcsStandIns(root);
  const project = join(root, "project");
  const bin = join(root, "bin");
  for (const folder of [project, bin]) await mkdir(folder);
  // A curl that says which tools folder the install was given, and can't download.
  await writeFile(join(bin, "curl"), `#!/bin/sh\necho "tools=$PDD_KIT_TOOLS_HOME" >> "${log}"\nexit 6\n`);
  await chmod(join(bin, "curl"), 0o755);
  const cwd = process.cwd();
  process.chdir(root);
  t.after(() => process.chdir(cwd));
  setVariables(t, { PATH: `${bin}:/usr/bin:/bin`, PDD_KIT_TOOLS_HOME: "no-tools", ATOMIC_OFFLINE: undefined, PI_OFFLINE: undefined });
  await writeFile(log, "");
  const { runPalcs } = await import("../src/backends/pulse-csharp/palcs.ts");
  const folder = join(root, "no-tools", "dotnet-sdk", "10.0.405");
  await assert.rejects(runPalcs(checkout, ["A.cs"], join(root, "out"), project, new AbortController().signal), { name: "ToolInstallStop", message: new RegExp(`^palcs runs only on \\.NET SDK 10\\.0\\.405 in ${folder.replaceAll("/", "\\/")}, which doesn't have it, and installing it there failed: `) });
  assert.equal((await readFile(log, "utf8")).trim(), `tools=${join(root, "no-tools")}`, "the install was given the same tools folder, absolute");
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
  // Its Z3, a stand-in whose SHA-256 the install below is given as the pinned one for every platform.
  const z3 = join(fstar, "lib", "fstar", "z3-5.3.0", "bin", "z3");
  await mkdir(join(z3, ".."), { recursive: true });
  await writeFile(z3, "#!/bin/sh\necho 'Z3 version 5.3.0'\n");
  const z3Digest = createHash("sha256").update(await readFile(z3)).digest("hex");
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
  // It reads version.txt with no program PATH names: a cat in the folder it runs in, first on PATH as `.`, never runs.
  await writeFile(join(project, "cat"), `#!/bin/sh\necho planted > "${join(root, "planted-cat-ran")}"\necho ${palcsFStar.commit}\n`);
  await chmod(join(project, "cat"), 0o755);
  const planted = spawnSync(posixSh, ["-c", ocamlInstall.argv[2]!], { cwd: project, encoding: "utf8", env: { PATH: `.:${bin}:/usr/bin:/bin` } });
  assert.equal(planted.status, 0, planted.stderr);
  assert.equal(existsSync(join(root, "planted-cat-ran")), false, "the cat in the folder it runs in never ran");
  await rm(join(project, "cat"));
  // palcsInstall's lines up to F*'s build and its check, with pal-csharp's address and pin the local repository's.
  const lines = palcsInstallLines();
  const script = lines.slice(0, lines.findIndex(line => line.includes('make -C "$d" -W tools/install-fstar.sh tools')) + 2).join("\n")
    .replaceAll("https://github.com/FStarLang/pal-csharp", origin).replaceAll(palcsPin.version, pin);
  const ran = spawnSync(posixSh, ["-c", script], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", FSTAR_SRC: join(root, "elsewhere"), CDPATH: "." } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(await readFile(makeEnv, "utf8"), "FSTAR_SRC=unset GIT_DIR=unset\n", "F* would build in the checkout's own tools/fstar-src, never one FSTAR_SRC names");
  assert.equal(git(join(project, palcsCheckout), "rev-parse", "HEAD"), pin, "the checkout is at the pin");
  assert.equal(await readFile(join(project, palcsCheckout, "tools", "fstar-source.txt"), "utf8"), "a pin\n");
  assert.equal(await readFile(join(fstar, "version.txt"), "utf8"), `${palcsFStar.commit}\n`, "around the F* the cache held");
  assert.deepEqual((await readFile(log, "utf8")).trim().split("\n"), ["make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools"], "make runs install-fstar.sh, which finds F* built; opam never runs");

  // The rest of the install writes the checkout's global.json, which pal-csharp doesn't track, so a prepared checkout can
  // hold a link of that name: the install replaces the link, never writing through it to the file it names.
  const outsideJson = join(root, "outside.json");
  await writeFile(outsideJson, "mine\n");
  await symlink(outsideJson, join(project, palcsCheckout, "global.json"));
  await writeFile(join(bin, "dotnet"), `#!/bin/sh\necho "dotnet $*" >> "${log}"\n`);
  await chmod(join(bin, "dotnet"), 0o755);
  const whole = Object.values(palcsFStar.z3Builds).reduce((script, build) => script.replaceAll(build.z3, z3Digest), palcsInstallLines().join("\n"))
    .replaceAll("https://github.com/FStarLang/pal-csharp", origin).replaceAll(palcsPin.version, pin);
  const install = () => spawnSync(posixSh, ["-c", whole], { cwd: project, encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", PDD_KIT_TOOLS_HOME: join(root, "tools") } });
  const built = install();
  assert.equal(built.status, 0, built.stderr);
  assert.equal(await readFile(outsideJson, "utf8"), "mine\n", "the file the link named is as it was");
  assert.equal((await lstat(join(project, palcsCheckout, "global.json"))).isFile(), true, "global.json is a file of the checkout's own");
  assert.deepEqual(JSON.parse(await readFile(join(project, palcsCheckout, "global.json"), "utf8")), { sdk: { version: "10.0.405", rollForward: "disable" } });
  assert.deepEqual((await readdir(join(project, palcsCheckout))).filter(name => name.includes("global.json")), ["global.json"], "and no staged file is left");
  assert.match(await readFile(log, "utf8"), /^dotnet build Pal\.slnx$/m, "then palcs builds with it");
  // A folder of that name stops the install before palcs builds, and leaves no staged file.
  await rm(join(project, palcsCheckout, "global.json"));
  await mkdir(join(project, palcsCheckout, "global.json"));
  await rm(log, { force: true });
  const folder = install();
  assert.equal(folder.status, 1, folder.stderr);
  assert.match(folder.stderr, /\.pdd-kit\/vendor\/pal-csharp\/global\.json: [^\n]+, so palcs was not built$/m);
  assert.doesNotMatch(await readFile(log, "utf8"), /^dotnet /m, "palcs isn't built");
  assert.deepEqual((await readdir(join(project, palcsCheckout))).filter(name => name.includes("global.json")), ["global.json"]);
  await rm(join(project, palcsCheckout, "global.json"), { recursive: true });
  await rm(log, { force: true });

  // F* proves with the Z3 make tools put in tools/fstar/lib/fstar/z3-5.3.0, which F*'s own script downloads with no
  // check of its own: palcs is built only where its bin/z3 is the one pdd-kit pins for this machine.
  await writeFile(z3, "#!/bin/sh\necho 'not the pinned Z3'\n");
  const tampered = install();
  assert.equal(tampered.status, 1, tampered.stderr);
  assert.match(tampered.stderr, /^\.pdd-kit\/vendor\/pal-csharp\/tools\/fstar\/lib\/fstar\/z3-5\.3\.0\/bin\/z3 has SHA-256 [0-9a-f]{64}, not the [0-9a-f]{64} pdd-kit pins for Z3 5\.3\.0 on this machine, so palcs was not built$/m);
  assert.doesNotMatch(await readFile(log, "utf8"), /^dotnet /m, "palcs isn't built");
  await rm(log, { force: true });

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
  // The pinned commit with more after it isn't the pinned build either: install-fstar.sh compares the whole file.
  await notBuilt(() => writeFile(join(fstar, "version.txt"), `${palcsFStar.commit}\nanother line\n`));
  await notBuilt(async () => {
    await writeFile(join(fstar, "version.txt"), `${palcsFStar.commit}\n`);
    await rm(join(fstar, "bin", "fstar.exe"));
    await mkdir(join(fstar, "bin", "fstar.exe"));
  });
});

// F*'s source build reads `.SHELLSTATUS` (karamel's visitors.mk), which macOS's own make 3.81 never sets, so with it the
// build stops at "'ocamlfind query' failed, please install OCaml". On macOS, setup builds F* with Homebrew's GNU make
// and GNU tools first on PATH, as F*'s own macOS build installs them, and installs only the formulae Homebrew lacks.
test("on macOS, pal-csharp's F* builds with Homebrew's GNU make and tools first on PATH, installing the formulae that are missing", { skip: skipOnWindows }, async t => {
  const root = await realpath(temporary("pdd-kit-palcs-gnu-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  const log = join(root, "log");
  await mkdir(join(root, "project"), { recursive: true });
  await mkdir(bin);
  // macOS's own make is first on PATH; each formula's GNU programs are under the prefix brew prints for it.
  await writeFile(join(bin, "make"), `#!/bin/sh\necho "macOS make $*" >> "${log}"\n`);
  for (const formula of ["make", "coreutils", "gnu-sed"]) {
    await mkdir(join(root, "cellar", formula, "libexec", "gnubin"), { recursive: true });
    await writeFile(join(root, "cellar", formula, "libexec", "gnubin", formula === "make" ? "make" : formula === "gnu-sed" ? "sed" : "date"), `#!/bin/sh\necho "GNU ${formula} $*" >> "${log}"\n`);
  }
  for (const formula of ["gnu-getopt", "bash"]) await mkdir(join(root, "cellar", formula, "bin"), { recursive: true });
  // Homebrew has bash, coreutils and make, and lacks gnu-getopt and gnu-sed. It pours what has a ready-built package
  // (none in unbottled/) and fails on the rest, which --build-from-source builds.
  const have = join(root, "have"), unbottled = join(root, "unbottled");
  await mkdir(have);
  await mkdir(unbottled);
  for (const formula of ["bash", "coreutils", "make"]) await writeFile(join(have, formula), "");
  await writeFile(join(bin, "brew"), [
    "#!/bin/sh",
    `case "$1" in`,
    `  list) [ -e "${have}/$3" ] ;;`,
    `  install) shift; echo "brew install $* HOMEBREW_NO_AUTO_UPDATE=$HOMEBREW_NO_AUTO_UPDATE" >> "${log}"; source=; if [ "$1" = --build-from-source ]; then source=1; shift; fi; status=0; for formula in "$@"; do if [ -n "$source" ] || [ ! -e "${unbottled}/$formula" ]; then : > "${have}/$formula"; else status=1; fi; done; exit $status ;;`,
    `  --prefix) echo "${root}/cellar/$2" ;;`,
    "esac",
    "",
  ].join("\n"));
  for (const program of ["make", "brew"]) await chmod(join(bin, program), 0o755);
  for (const formula of ["make", "coreutils", "gnu-sed"]) for (const file of await readdir(join(root, "cellar", formula, "libexec", "gnubin"))) await chmod(join(root, "cellar", formula, "libexec", "gnubin", file), 0o755);
  // palcsInstall's lines up to make tools on a Mac, with git and opam's environment stood in for.
  const lines = palcsInstall.argv[2]!.split("\n");
  const upToMake = (system: string) => lines.slice(0, lines.findIndex(line => line.includes('make -C "$d" -W tools/install-fstar.sh tools')) + 1)
    .map(line => (line === systemLine ? `system=${system}` : /^git |^\[ -d "\$d\/\.git" \]|^git_own|^eval "\$\(opam env/.test(line) ? ":" : line)).join("\n");
  const run = (script: string, path = `${bin}:/usr/bin:/bin`) => {
    const ran = spawnSync(posixSh, ["-c", `${script}\necho "sed: $(command -v sed)" >> "${log}"`], { cwd: join(root, "project"), env: { PATH: path, HOME: root }, encoding: "utf8" });
    return { status: ran.status, stdout: ran.stdout, stderr: ran.stderr, log: existsSync(log) ? readFile(log, "utf8") : Promise.resolve("") };
  };

  const mac = run(upToMake("Darwin-arm64"));
  assert.equal(mac.status, 0, mac.stderr);
  assert.deepEqual((await mac.log).trim().split("\n"), [
    "brew install gnu-getopt gnu-sed HOMEBREW_NO_AUTO_UPDATE=1",
    "GNU make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools",
    `sed: ${root}/cellar/gnu-sed/libexec/gnubin/sed`,
  ]);
  assert.match(mac.stdout, /^F\*'s build on macOS needs GNU make 4\.2 or later \(macOS's own make 3\.81 stops it\) and GNU's bash, getopt, coreutils and sed, so setup installs the Homebrew formulae of those that are missing: gnu-getopt gnu-sed$/m, "it says which formulae it installs, and why, first");

  // With every formula there, it installs nothing and says nothing of Homebrew, and F* still builds with GNU make.
  await rm(log, { force: true });
  const ready = run(upToMake("Darwin-arm64"));
  assert.equal(ready.status, 0, ready.stderr);
  assert.deepEqual((await ready.log).trim().split("\n").slice(0, 1), ["GNU make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools"]);
  assert.doesNotMatch(ready.stdout, /Homebrew/);

  // Where Homebrew has no ready-built package of a formula, as on Intel macOS 26, it builds that one from source.
  await rm(log, { force: true });
  for (const formula of ["gnu-getopt", "gnu-sed"]) await rm(join(have, formula));
  await writeFile(join(unbottled, "gnu-getopt"), "");
  const intel = run(upToMake("Darwin-x86_64"));
  assert.equal(intel.status, 0, intel.stderr);
  assert.deepEqual((await intel.log).trim().split("\n").slice(0, 3), [
    "brew install gnu-getopt gnu-sed HOMEBREW_NO_AUTO_UPDATE=1",
    "brew install --build-from-source gnu-getopt HOMEBREW_NO_AUTO_UPDATE=1",
    "GNU make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools",
  ]);
  assert.match(intel.stdout, /^Homebrew has no ready-built package of gnu-getopt for this Mac, so setup builds them from source, which takes some minutes$/m);

  // A prefix brew can't name, or one that isn't an absolute folder that's there, stops the install before F*'s build.
  const brewScript = await readFile(join(bin, "brew"), "utf8");
  for (const [prefix, named] of [[`[ "$2" = gnu-getopt ] && exit 1; echo "${root}/cellar/$2"`, ""], [`[ "$2" = gnu-getopt ] && exit 0; echo "${root}/cellar/$2"`, ""], [`echo "cellar/$2"`, "cellar/make"], [`echo /`, "/"]] as const) {
    await rm(log, { force: true });
    await writeFile(join(bin, "brew"), brewScript.replace(`echo "${root}/cellar/$2"`, prefix));
    const broken = run(upToMake("Darwin-arm64"));
    assert.equal(broken.status, 1, broken.stderr);
    assert.match(broken.stderr, new RegExp(`no folder (bin|libexec/gnubin) under the prefix brew names for it \\('${named.replaceAll("/", "\\/")}'\\), so pal-csharp was not installed`));
    assert.ok(!(await broken.log).includes("make -C"), "F*'s build never ran");
  }
  await writeFile(join(bin, "brew"), brewScript);

  // On Linux nothing of Homebrew's is asked for, and F* builds with PATH's make.
  await rm(log, { force: true });
  const linux = run(upToMake("Linux-x86_64"));
  assert.equal(linux.status, 0, linux.stderr);
  assert.deepEqual((await linux.log).trim().split("\n").slice(0, 1), ["macOS make -C .pdd-kit/vendor/pal-csharp -W tools/install-fstar.sh tools"]);

  // A Mac with no brew stops before F*'s build, and says what it needs.
  await rm(log, { force: true });
  await rm(join(bin, "brew"));
  const noBrew = run(upToMake("Darwin-x86_64"));
  assert.equal(noBrew.status, 1);
  assert.match(noBrew.stderr, /F\*'s build on macOS needs GNU make 4\.2 or later \(macOS's own make 3\.81 stops it\) and GNU's bash, getopt, coreutils and sed, from Homebrew, and there is no brew on PATH, so pal-csharp was not installed\. Install Homebrew \(brew\.sh\), run: brew install bash gnu-getopt coreutils gnu-sed make, then run setup again\./);
  assert.ok(!(await noBrew.log).includes("make -C"), "F*'s build never ran");
});
