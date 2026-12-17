import { setVariables, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { delimiter, dirname, join, sep } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import { systemLine } from "../src/backends/system.ts";
import { findUnzipLines, unzipLine } from "../src/backends/unzip-rules.ts";
import { elanInstallLines, leanToolchainInstallLines, pinnedLeanEnvironment, pinnedLeanInstalled, pinnedLeanPackageLines } from "../src/backends/lean-kit/elan.ts";
import { pinnedLeanLines } from "../src/backends/lean-kit/lean-shell.ts";
import { elanPin, elanToolchainFolder, leanToolchainPin, nativeLeanPin } from "../src/backends/lean-kit/pins.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { lemmascript, lemmascriptBootstrap } from "../src/backends/lemmascript/index.ts";

const run = promisify(execFile);
const skipWithoutShell = process.platform === "win32" ? "the fake elan-init and its archive are a shell script and a tar.gz" : false;
const releases = `https://github.com/leanprover/elan/releases/download/v${elanPin.version}/`;

test("native Lean installs separately from the release required by LemmaScript", () => {
  const script = leanToolchainInstallLines(nativeLeanPin).join("\n");
  assert.ok(script.includes(`https://github.com/leanprover/lean4/releases/download/v${nativeLeanPin.version}/$archive`));
  assert.ok(script.includes(elanToolchainFolder(nativeLeanPin.toolchain)));
  for (const { file, sha256 } of Object.values(nativeLeanPin.archives)) {
    assert.ok(script.includes(`archive=${file} pinned=${sha256}`));
  }
  assert.equal(leanToolchainPin.toolchain, lscPin.lean);
});

test("lean install checks the native toolchain offline, refusing a missing or mismatched installation", { skip: skipWithoutShell }, async t => {
  const home = temporary("pdd-kit-native-lean-");
  const bin = join(home, "toolchains", elanToolchainFolder(nativeLeanPin.toolchain), "bin");
  setVariables(t, { ELAN_HOME: home, ELAN_TOOLCHAIN: lscPin.lean, ATOMIC_OFFLINE: "1" });
  const install = async (...args: string[]) => {
    let out = "", err = "";
    const code = await runTool("lean", "install", args, { out: text => { out += text; }, err: text => { err += text; } });
    return { code, out, err };
  };
  assert.equal((await install("unexpected")).code, 2);
  const missing = await install();
  assert.equal(missing.code, 1);
  assert.match(missing.err, /offline/);
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "lean"), "#!/bin/sh\necho wrong\n", { mode: 0o755 });
  await writeFile(join(bin, "lake"), `#!/bin/sh\ntest "$ELAN_TOOLCHAIN" = "${nativeLeanPin.toolchain}"\n`, { mode: 0o755 });
  assert.equal((await install()).code, 1);
  await writeFile(join(bin, "lean"), `#!/bin/sh\ntest "$1" = --githash && echo ${nativeLeanPin.commit}\n`);
  assert.deepEqual(await install(), { code: 0, out: `Native Lean toolchain: ${nativeLeanPin.toolchain}\n`, err: "" });
  assert.equal(process.env.ELAN_TOOLCHAIN, lscPin.lean);
  await writeFile(join(bin, "lake"), "#!/bin/sh\nexit 1\n");
  assert.equal((await install()).code, 1);
});

test("the internal CI bootstrap checks the pinned elan release archive's SHA-256 before installing the Lean toolchain", () => {
  const script = lemmascriptBootstrap[1]!.run.argv[2]!;
  assert.deepEqual(lemmascriptBootstrap[1]!.run.argv.slice(0, 2), ["/bin/sh", "-c"]);
  for (const { file, sha256 } of Object.values(elanPin.archives)) {
    assert.ok(script.includes(`archive=${file} pinned=${sha256}`), `${file} is pinned with its SHA-256`);
  }
  assert.ok(script.includes(releases), "it downloads from the pinned release");
  assert.doesNotMatch(script, /elan-init\.sh|raw\.githubusercontent|master/, "never elan's unpinned installer script");
  assert.ok(script.indexOf("not the $pinned pdd-kit pins") < script.indexOf("tar -xzf"), "the checksum is checked before anything is unpacked");
  assert.ok(script.includes(`${findUnzipLines().join("\n")}\n`) && script.includes(`*.zip) ${unzipLine('"$work/$archive"', '"$work/elan"')} ;;`), "Windows' zip is unpacked as the Verus install unpacks its own: unzip, else Windows' tar.exe, else a stop naming both");
  assert.match(script, /"\$curl" --disable --proto '=https' --tlsv1\.2 /, "curl reads no configuration file: --disable is its first argument");
  assert.deepEqual(lemmascriptBootstrap.map(step => step.run.argv[0]), ["/bin/sh", "/bin/sh", "/bin/sh", "/bin/sh"]);
  assert.match(lemmascriptBootstrap[1]!.name, /pinned elan/);
  assert.ok(lemmascript.setup.pins.some(pin => pin.tool === "elan" && pin.version === elanPin.version));
});

test("the internal CI bootstrap checks the pinned Lean release zip's SHA-256 and installs it where elan finds it", () => {
  assert.equal(leanToolchainPin.toolchain, lscPin.lean, "the toolchain installed is the one LemmaScript's lean-toolchain names");
  const script = lemmascriptBootstrap[2]!.run.argv[2]!;
  assert.deepEqual(lemmascriptBootstrap[2]!.run.argv.slice(0, 2), ["/bin/sh", "-c"]);
  for (const { file, sha256 } of Object.values(leanToolchainPin.archives)) {
    assert.ok(script.includes(`archive=${file} pinned=${sha256}`), `${file} is pinned with its SHA-256`);
  }
  assert.ok(script.includes(`https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}/$archive`));
  assert.ok(script.indexOf("not the $pinned pdd-kit pins") < script.indexOf("unzip"), "the checksum is checked before anything is unpacked");
  assert.ok(script.includes(`${findUnzipLines().join("\n")}\n${unzipLine('"$work/$archive"', '"$work/lean"')}\n`), "the zip is unpacked as the Verus install unpacks its own: unzip, else Windows' tar.exe, else a stop naming both");
  for (const command of lemmascriptBootstrap.map(step => step.run)) {
    assert.doesNotMatch(command.argv.join(" "), /elan toolchain install|elan-init\.sh/, "no unpinned download");
  }
});

/**
 * The install script with its download pointed at `folder`, a local copy of the release, and `machine` in place of what
 * `uname` says when given; nothing else in it changes, so its checksum and unpack steps are the ones setup and CI run.
 */
const localScript = (folder: string, replace: Readonly<Record<string, string>> = {}, lines = elanInstallLines(), release = releases) => {
  let script = lines.join("\n").replace(release, `file://${folder}/`).replace("--proto '=https'", "--proto '=https,file'");
  for (const [from, to] of Object.entries(replace)) script = script.replace(from, to);
  return script;
};

/** A release folder with a fake elan-init, packed the way elan packs it, under every tar.gz name the pin has. */
async function fakeRelease(root: string): Promise<{ folder: string; sha256: string; ran: string }> {
  const folder = join(root, "release");
  const pack = join(root, "pack");
  const ran = join(root, "ran");
  await mkdir(folder, { recursive: true });
  await mkdir(pack, { recursive: true });
  await writeFile(join(pack, "elan-init"), `#!/bin/sh\nprintf '%s\\n' "$@" > '${ran}'\n`);
  await chmod(join(pack, "elan-init"), 0o755);
  const archive = join(root, "elan.tar.gz");
  await run("tar", ["-czf", archive, "-C", pack, "elan-init"]);
  const bytes = await readFile(archive);
  for (const { file } of Object.values(elanPin.archives)) if (file.endsWith(".tar.gz")) await writeFile(join(folder, file), bytes);
  return { folder, sha256: createHash("sha256").update(bytes).digest("hex"), ran };
}

const exists = (path: string) => stat(path).then(() => true, () => false);

test("an archive whose SHA-256 isn't the pinned one stops the install before it is unpacked or run", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-elan-");
  try {
    const { folder, ran } = await fakeRelease(root);
    const failed = await run("sh", ["-c", localScript(folder)], { env: { PATH: "/usr/bin:/bin", HOME: root } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(failed?.code, 1);
    assert.match(failed!.stderr, /^elan-[\w-]+\.tar\.gz has SHA-256 [0-9a-f]{64}, not the [0-9a-f]{64} pdd-kit pins, so nothing was installed$/m);
    assert.equal(await exists(ran), false, "elan-init never ran");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the pinned archive's elan-init runs as elan's own installer runs it, and GitHub Actions' later steps find elan", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-elan-");
  try {
    const { folder, sha256, ran } = await fakeRelease(root);
    const pinned = Object.fromEntries(Object.values(elanPin.archives).map(({ sha256: pin }) => [`pinned=${pin}`, `pinned=${sha256}`]));
    let script = localScript(folder);
    for (const [from, to] of Object.entries(pinned)) script = script.replace(from, to);
    const githubPath = join(root, "github-path");
    await run("sh", ["-c", script], { env: { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: join(root, "elan-home"), GITHUB_PATH: githubPath } });
    assert.equal(await readFile(ran, "utf8"), "-y\n--default-toolchain\nnone\n");
    assert.equal(await readFile(githubPath, "utf8"), `${join(root, "elan-home")}/bin\n`);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a machine the pin has no archive for stops before anything is downloaded, and an elan already on PATH is left as it is", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-elan-");
  try {
    const { folder, ran } = await fakeRelease(root);
    // elan is installed for the pinned Lean alone, so a machine Lean has no build for stops it first.
    const unknown = localScript(folder, { [systemLine]: 'system="Plan9-mips"' });
    const failed = await run("sh", ["-c", unknown], { env: { PATH: "/usr/bin:/bin", HOME: root } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(failed?.code, 1);
    assert.equal(failed!.stderr.trim(), `Lean ${leanToolchainPin.version} has no build for this machine (Plan9-mips), so nothing was installed: pdd-kit installs it on x86_64-unknown-linux-gnu, aarch64-unknown-linux-gnu, x86_64-apple-darwin, aarch64-apple-darwin, x86_64-pc-windows-msvc`);
    const bin = join(root, "bin");
    await mkdir(bin);
    await writeFile(join(bin, "elan"), "#!/bin/sh\n");
    await chmod(join(bin, "elan"), 0o755);
    await run("sh", ["-c", localScript(folder)], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root } });
    assert.equal(await exists(ran), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const leanReleases = `https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}/`;
const skipWithoutZip = skipWithoutShell || (process.platform === "win32" ? "zip" : false);

/** A release folder with a fake Lean toolchain zip, one `lean-<version>-<platform>` folder with `bin/lean`, under every zip name the pin has. */
async function fakeLeanRelease(root: string, withLean = true): Promise<{ folder: string; sha256: string }> {
  const folder = join(root, "lean-release");
  const pack = join(root, "lean-pack");
  await mkdir(folder, { recursive: true });
  await mkdir(join(pack, "lean-4.34.0-test", "bin"), { recursive: true });
  await writeFile(join(pack, "lean-4.34.0-test", "bin", withLean ? "lean" : "lake"), "#!/bin/sh\necho fake lean\n");
  await chmod(join(pack, "lean-4.34.0-test", "bin", withLean ? "lean" : "lake"), 0o755);
  const archive = join(root, "lean.zip");
  await run("zip", ["-qr", archive, "lean-4.34.0-test"], { cwd: pack });
  const bytes = await readFile(archive);
  for (const { file } of Object.values(leanToolchainPin.archives)) await writeFile(join(folder, file), bytes);
  return { folder, sha256: createHash("sha256").update(bytes).digest("hex") };
}

const leanScript = (folder: string, sha256?: string) => {
  let script = localScript(folder, {}, leanToolchainInstallLines(), leanReleases);
  if (sha256 !== undefined) for (const { sha256: pin } of Object.values(leanToolchainPin.archives)) script = script.replace(`pinned=${pin}`, `pinned=${sha256}`);
  return script;
};

test("a Lean zip whose SHA-256 isn't the pinned one stops the install before it is unpacked, and nothing lands in elan's toolchains", { skip: skipWithoutZip }, async () => {
  const root = temporary("pdd-kit-lean-");
  try {
    const { folder } = await fakeLeanRelease(root);
    const elanHome = join(root, "elan-home");
    const failed = await run("sh", ["-c", leanScript(folder)], { env: { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: elanHome } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(failed?.code, 1);
    assert.match(failed!.stderr, /^lean-4\.34\.0-[\w]+\.zip has SHA-256 [0-9a-f]{64}, not the [0-9a-f]{64} pdd-kit pins, so nothing was installed$/m);
    assert.deepEqual(await readdir(join(elanHome, "toolchains")), [], "the work folder is gone and no toolchain is there");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the pinned Lean zip's toolchain moves to the folder elan names leanprover/lean4:v4.34.0, with no elan on PATH, and a folder already there is left as it is", { skip: skipWithoutZip }, async () => {
  const root = temporary("pdd-kit-lean-");
  try {
    const { folder, sha256 } = await fakeLeanRelease(root);
    const elanHome = join(root, "elan-home");
    const env = { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: elanHome };
    await run("sh", ["-c", leanScript(folder, sha256)], { env });
    const toolchain = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0");
    assert.equal(await readFile(join(toolchain, "bin", "lean"), "utf8"), "#!/bin/sh\necho fake lean\n");
    assert.deepEqual(await readdir(join(elanHome, "toolchains")), ["leanprover--lean4---v4.34.0"], "only the toolchain, no work folder");
    await writeFile(join(toolchain, "kept"), "");
    await run("sh", ["-c", leanScript(folder, sha256)], { env });
    assert.equal(await exists(join(toolchain, "kept")), true, "a toolchain folder already there is left as it is");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a checked Lean zip without one toolchain folder holding bin/lean installs nothing", { skip: skipWithoutZip }, async () => {
  const root = temporary("pdd-kit-lean-");
  try {
    const { folder, sha256 } = await fakeLeanRelease(root, false);
    const elanHome = join(root, "elan-home");
    const failed = await run("sh", ["-c", leanScript(folder, sha256)], { env: { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: elanHome } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(failed?.code, 1);
    assert.match(failed!.stderr, /holds no one toolchain folder with bin\/lean, so nothing was installed/);
    assert.deepEqual(await readdir(join(elanHome, "toolchains")), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an install that loses the race for the toolchain folder uses the winner's when it holds bin/lean, stops when it doesn't, and never writes into it", { skip: skipWithoutZip }, async () => {
  const root = temporary("pdd-kit-lean-");
  try {
    const { folder, sha256 } = await fakeLeanRelease(root);
    const elanHome = join(root, "elan-home");
    const toolchains = join(elanHome, "toolchains");
    const toolchain = join(toolchains, "leanprover--lean4---v4.34.0");
    const env = { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: elanHome };
    const place = 'system_run mv "$work/place/${dest##*/}" "$toolchains/"';
    assert.ok(leanScript(folder, sha256).includes(place));
    // Another install puts its toolchain there between the run's look and its move: the move fails, and the run uses
    // that one, as it made it.
    const late = leanScript(folder, sha256).replace(place, `command -p mkdir -p "$dest/bin" && command -p touch "$dest/bin/lean" "$dest/winner"\n${place}`);
    await run("sh", ["-c", late], { env });
    assert.deepEqual((await readdir(toolchain, { recursive: true })).sort(), ["bin", join("bin", "lean"), "winner"], "the winner's folder is as it made it, with nothing of the run's inside");
    assert.deepEqual(await readdir(toolchains), ["leanprover--lean4---v4.34.0"], "the run's own folder is gone");
    await rm(toolchain, { recursive: true });
    // A folder of the name without bin/lean: the run stops, and leaves it as it is.
    const foreign = leanScript(folder, sha256).replace(place, `command -p mkdir -p "$dest" && command -p touch "$dest/kept"\n${place}`);
    const stopped = await run("sh", ["-c", foreign], { env }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(stopped?.code, 1);
    assert.match(stopped!.stderr, /^the toolchain couldn't be moved to .*leanprover--lean4---v4\.34\.0, and no toolchain with bin\/lean is there, so nothing was installed$/m);
    assert.deepEqual(await readdir(toolchain), ["kept"]);
    assert.deepEqual(await readdir(toolchains), ["leanprover--lean4---v4.34.0"]);
    await rm(toolchain, { recursive: true });
    // The run unpacks inside elan's own toolchains folder, so its move is a rename on one filesystem, never a copy.
    const staged = join(root, "staged");
    const where = leanScript(folder, sha256).replace(place, `command -p printf '%s\\n' "$work" > "$STAGED"\n${place}`);
    await run("sh", ["-c", where], { env: { ...env, STAGED: staged } });
    assert.equal(dirname(await readFile(staged, "utf8").then(text => text.trim())), toolchains);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("two installs of the pinned Lean toolchain at once leave one toolchain and none of their own folders, and both succeed", { skip: skipWithoutZip }, async () => {
  const root = temporary("pdd-kit-lean-");
  try {
    const { folder, sha256 } = await fakeLeanRelease(root);
    const elanHome = join(root, "elan-home");
    const env = { PATH: "/usr/bin:/bin", HOME: root, ELAN_HOME: elanHome };
    for (let round = 0; round < 5; round++) {
      await Promise.all([run("sh", ["-c", leanScript(folder, sha256)], { env }), run("sh", ["-c", leanScript(folder, sha256)], { env })]);
      const toolchain = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0");
      assert.equal(await readFile(join(toolchain, "bin", "lean"), "utf8"), "#!/bin/sh\necho fake lean\n");
      assert.deepEqual(await readdir(join(elanHome, "toolchains")), ["leanprover--lean4---v4.34.0"]);
      assert.equal((await readdir(toolchain)).includes("leanprover--lean4---v4.34.0"), false, "no toolchain inside another");
      await rm(toolchain, { recursive: true });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

/**
 * A Lake package folder whose lean-toolchain says `named`, with `bin`, a folder for PATH holding a lake that isn't the
 * pinned toolchain's: it records that it ran in `ran`, as the pinned toolchain's lake (`fakeToolchain`) does when LAKE_RAN
 * names `ran`.
 */
async function guardedPackage(root: string, named: string | undefined): Promise<{ pkg: string; bin: string; ran: string }> {
  const pkg = join(root, "pkg");
  const bin = join(root, "bin");
  const ran = join(root, "lake-ran");
  await mkdir(pkg, { recursive: true });
  await mkdir(bin, { recursive: true });
  if (named !== undefined) await writeFile(join(pkg, "lean-toolchain"), named);
  await writeFile(join(bin, "lake"), `#!/bin/sh\nprintf '%s\\n' "a lake on PATH" > '${ran}'\n`);
  await chmod(join(bin, "lake"), 0o755);
  return { pkg, bin, ran };
}

/**
 * The pinned toolchain's folder under `elanHome`, as pdd-kit's pinned Lean install leaves it as far as the checks look: a
 * `bin/lean`, and a `bin/lake` that writes which lake it is, ELAN_TOOLCHAIN and ELAN_HOME to the file LAKE_RAN names.
 */
async function fakeToolchain(elanHome: string, lake = `#!/bin/sh\nprintf '%s\\n' "the pinned lake" "$ELAN_TOOLCHAIN" "$ELAN_HOME" > "$LAKE_RAN"\n`): Promise<void> {
  const bin = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0", "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, `lean${exe}`), "", { mode: 0o755 });
  await writeFile(join(bin, `lake${exe}`), lake);
  await chmod(join(bin, `lake${exe}`), 0o755);
}

/** The suffix this system's programs have: what the pinned toolchain's `lean` and `lake` are named with. */
const exe = process.platform === "win32" ? ".exe" : "";

/** What the pinned toolchain's lake from `fakeToolchain` writes, run from `elanHome`. */
const ranPinned = (elanHome: string) => `the pinned lake\nleanprover/lean4:v4.34.0\n${elanHome}\n`;

const guardedBuild = [...pinnedLeanLines(), 'cd "$1"', ...pinnedLeanPackageLines(), "lake build"].join("\n");

test("a separate build and the audit find the installed Lean archive without an elan environment from setup", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-archive-");
  const { pkg, ran } = await guardedPackage(root, `${lscPin.lean}\n`);
  const tools = join(root, "tools with spaces");
  const home = join(tools, "lean", leanToolchainPin.version);
  await fakeToolchain(home);
  const env = { HOME: root, PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, PDD_KIT_TOOLS_HOME: ` ${tools} `, LAKE_RAN: ran };
  assert.ok("problem" in await pinnedLeanEnvironment(pkg, env));
  await writeFile(join(home, "pdd-kit-build.json"), JSON.stringify({ tool: "lean", version: leanToolchainPin.version, platform: `${process.platform}-${process.arch}` }));
  const lean = await pinnedLeanEnvironment(pkg, env);
  assert.ok("env" in lean && lean.env.ELAN_HOME === home);
  await run("sh", ["-c", guardedBuild, "guard", pkg], { env });
  assert.equal(await readFile(ran, "utf8"), ranPinned(home));
});

test("a build runs the installed pinned toolchain's own lake, never one PATH names, with ELAN_TOOLCHAIN naming it, so elan selects nothing it would download", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-guard-");
  try {
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\r\n");
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    await run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, ELAN_TOOLCHAIN: "leanprover/lean4:v4.30.0", LAKE_RAN: ran } });
    assert.equal(await readFile(ran, "utf8"), ranPinned(elanHome), "the pinned toolchain's own lake ran, not the one PATH named first; a lean-toolchain with a Windows line ending is the pinned one, and an ELAN_TOOLCHAIN set before is replaced");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a Lake package whose lean-toolchain names another toolchain, or none, stops before lake, and so does a machine without the pinned toolchain installed", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-guard-");
  try {
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    const other = "names leanprover/lean4:v4.30.0, not leanprover/lean4:v4.34.0";
    const unnamed = "doesn't name leanprover/lean4:v4.34.0";
    // A repository's text is printed only when it is a toolchain name, and its folder without control characters, so it
    // can't start a line of its own, such as a GitHub Actions command, in a CI log.
    const cases: [string, string | undefined, string][] = [
      ["other", "leanprover/lean4:v4.30.0\n", other],
      ["bare", "leanprover/lean4:4.34.0\n", unnamed],
      ["none", undefined, unnamed],
      ["second-line", "leanprover/lean4:v4.30.0\n::error::second line\n", other],
      ["carriage-return", "leanprover/lean4:v4.30.0\r::error::same line\n", unnamed],
      ["escaped-newline", "leanprover/lean4:v4.30.0\\n::error::escaped %0A\n", unnamed],
      ["folder\n::error::named", "leanprover/lean4:v4.30.0\n", other],
    ];
    for (const [folder, named, says] of cases) {
      const { pkg, bin, ran } = await guardedPackage(join(root, folder), named);
      const failed = await run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
      assert.equal(failed?.code, 1, folder);
      assert.equal(failed!.stderr, `${pkg.replace(/\n/g, "")}/lean-toolchain ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name leanprover/lean4:v4.34.0 there\n`, folder);
      assert.equal(await exists(ran), false, "lake never ran");
    }
    const { pkg, bin, ran } = await guardedPackage(join(root, "missing"), "leanprover/lean4:v4.34.0\n");
    const failed = await run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: join(root, "empty-elan"), LAKE_RAN: ran } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    assert.equal(failed?.code, 1);
    assert.match(failed!.stderr, /^Lean 4\.34\.0 isn't where elan finds it \(.*empty-elan\/toolchains\/leanprover--lean4---v4\.34\.0\), so elan didn't run and downloaded nothing/);
    assert.equal(await exists(ran), false, "lake never ran");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a build runs only with an absolute elan home, the one it checked, and hands lake that home: an ELAN_HOME set but empty or relative stops it", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-home-");
  try {
    // The pinned toolchain under root/elan-home and under root/.elan: a relative ELAN_HOME of elan-home names the first
    // from root, where the build starts, and nothing from the package, where lake runs and elan would read it.
    for (const home of ["elan-home", ".elan"]) {
      await fakeToolchain(join(root, home));
    }
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    const build = (env: Record<string, string>) => run("sh", ["-c", guardedBuild, "guard", pkg], { cwd: root, env: { PATH: `${bin}:/usr/bin:/bin`, LAKE_RAN: ran, ...env } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    const refused: [Record<string, string>, string][] = [
      [{ HOME: root, ELAN_HOME: "" }, "ELAN_HOME is set but empty, which elan reads as the folder each command runs in"],
      [{ HOME: root, ELAN_HOME: "elan-home" }, "ELAN_HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
      // A Windows path is relative on Linux and macOS: elan there joins it to the folder each command runs in.
      [{ HOME: root, ELAN_HOME: "C:/elan-home" }, "ELAN_HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
      [{ HOME: root, ELAN_HOME: "C:\\elan-home" }, "ELAN_HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
      [{ HOME: root, ELAN_HOME: "\\\\server\\share" }, "ELAN_HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
      [{ HOME: root, ELAN_HOME: `${join(root, "elan-home")}\n::error::x` }, "ELAN_HOME holds a control character"],
      [{ HOME: root, ELAN_HOME: `${join(root, "elan-home")}:/usr/bin` }, "ELAN_HOME holds PATH's separator, which the pinned toolchain's folder can't carry on PATH"],
      [{ HOME: "" }, "ELAN_HOME isn't set and HOME is empty"],
      [{}, "ELAN_HOME isn't set and HOME is empty"],
      [{ HOME: "home" }, "HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
      [{ HOME: "C:/Users/me" }, "HOME isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in"],
    ];
    for (const [env, says] of refused) {
      const failed = await build(env);
      assert.equal(failed?.code, 1, JSON.stringify(env));
      assert.equal(failed!.stderr, `${says}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path\n`);
      assert.equal(await exists(ran), false, "lake never ran");
    }
    assert.equal(await build({ HOME: root, ELAN_HOME: join(root, "elan-home") }), undefined);
    assert.equal(await readFile(ran, "utf8"), ranPinned(join(root, "elan-home")), "an absolute ELAN_HOME is the one lake gets");
    assert.equal(await build({ HOME: root }), undefined);
    assert.equal(await readFile(ran, "utf8"), ranPinned(join(root, ".elan")), "with none, lake gets HOME's .elan, the one checked, as ELAN_HOME");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a pinned lake that isn't executable, or has only another system's name, stops the build, which never runs a lake PATH names in its place", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-lake-");
  try {
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    const bin = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0", "bin");
    // A working lake later on PATH, which records that it ran.
    const { pkg, bin: pathBin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    const build = () => run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `/usr/bin:/bin:${pathBin}`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran } }).then(() => undefined, (error: { code: number; stderr: string }) => error);
    const refusal = `Lean 4.34.0 isn't where elan finds it (${join(elanHome, "toolchains", "leanprover--lean4---v4.34.0")}), so elan didn't run and downloaded nothing: install it with PDD Kit's pinned Lean install first\n`;
    await chmod(join(bin, "lake"), 0o644);
    const notExecutable = await build();
    assert.deepEqual([notExecutable?.code, notExecutable?.stderr], [1, refusal], "a pinned lake that isn't executable");
    assert.equal(await exists(ran), false, "no lake ran, the one on PATH included");
    assert.ok("problem" in await pinnedLeanInstalled({ ELAN_HOME: elanHome }), "Node's helper refuses it too");
    await rename(join(bin, "lake"), join(bin, "lake.exe"));
    await chmod(join(bin, "lake.exe"), 0o755);
    await rename(join(bin, "lean"), join(bin, "lean.exe"));
    const windowsNames = await build();
    assert.deepEqual([windowsNames?.code, windowsNames?.stderr], [1, refusal], "only lake.exe and lean.exe, on Linux");
    assert.equal(await exists(ran), false, "no lake ran, the one on PATH included");
    assert.ok("problem" in await pinnedLeanInstalled({ ELAN_HOME: elanHome }), "Node's helper refuses it too");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a build hands the pinned lake no spelling of an inherited Lake override, ELAN_HOME or ELAN_TOOLCHAIN, only the pinned toolchain's own", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-override-");
  try {
    const elanHome = join(root, "elan-home");
    // The pinned lake records every variable Lake reads to pick a toolchain or a program, and every one elan reads to pick
    // its home or a toolchain, in any spelling: Windows reads names in any case.
    await fakeToolchain(elanHome, `#!/bin/sh\ncommand -p env | command -p grep -iE '^(LAKE_OVERRIDE_LEAN|LEAN|LEAN_SYSROOT|LAKE_HOME|ELAN|LEAN_CC|LEAN_AR|CURL|ELAN_HOME|ELAN_TOOLCHAIN)=' | command -p sort > "$LAKE_RAN"\n`);
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    const inherited = { LAKE_OVERRIDE_LEAN: "true", lake_override_lean: "true", Lake_Override_Lean: "true", LEAN: "/other/bin/lean", LEAN_SYSROOT: "/other", lean_sysroot: "/other", LAKE_HOME: "/other", ELAN: "/other/elan", LEAN_CC: "/other/cc", Lean_Ar: "/other/ar", CURL: "/other/curl", Elan_Home: "/other/elan-home", elan_toolchain: "leanprover/lean4:v4.29.0", Elan_Toolchain: "leanprover/lean4:v4.29.0" };
    await run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran, ...inherited } });
    const folder = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0");
    assert.equal(await readFile(ran, "utf8"), ["ELAN=", `ELAN_HOME=${elanHome}`, "ELAN_TOOLCHAIN=leanprover/lean4:v4.34.0", "LAKE_OVERRIDE_LEAN=false", `LEAN=${join(folder, "bin", "lean")}`, `LEAN_SYSROOT=${folder}`, ""].join("\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("in a Turkish locale too, a build hands the pinned lake only the pinned toolchain's own ELAN_HOME, ELAN_TOOLCHAIN and LAKE_OVERRIDE_LEAN", { skip: skipWithoutShell }, async (t) => {
  const root = temporary("pdd-kit-lean-locale-");
  try {
    // In tr_TR, `i` and `I` aren't each other's other case, so a case-insensitive match in that locale misses
    // Elan_Toolchain and Lake_Override_Lean. The locale is made in this test's own folder.
    const locales = join(root, "locales");
    await mkdir(locales);
    const made = await run("localedef", ["-i", "tr_TR", "-f", "UTF-8", join(locales, "tr_TR.UTF-8")]).then(() => true, () => false);
    if (!made) return t.skip("localedef can't make tr_TR.UTF-8 here");
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome, `#!/bin/sh\ncommand -p env | LC_ALL=C command -p grep -iE '^(ELAN_HOME|ELAN_TOOLCHAIN|LAKE_OVERRIDE_LEAN)=' | LC_ALL=C command -p sort > "$LAKE_RAN"\n`);
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    const inherited = { Elan_Home: "/other/elan-home", Elan_Toolchain: "leanprover/lean4:v4.29.0", elan_toolchain: "leanprover/lean4:v4.29.0", Lake_Override_Lean: "true", lake_override_lean: "true" };
    await run("sh", ["-c", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran, LOCPATH: locales, LC_ALL: "tr_TR.UTF-8", ...inherited } });
    assert.equal(await readFile(ran, "utf8"), [`ELAN_HOME=${elanHome}`, "ELAN_TOOLCHAIN=leanprover/lean4:v4.34.0", "LAKE_OVERRIDE_LEAN=false", ""].join("\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a build stops before lake when the environment's variable names can't be listed or matched, even after part of the list, rather than keep a spelling it couldn't see", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-names-");
  try {
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    // awk or grep then fails as a broken system's would, after writing part of its output: a function in the place of the
    // system's program, where the build runs it.
    const failing = "pdd_failing() { printf '%s\\n' PATH pdd_kit_names_end; return 2; }";
    for (const program of ["awk", "grep"] as const) {
      const build = guardedBuild.replace(`system_run ${program} `, "pdd_failing ");
      assert.notEqual(build, guardedBuild, `the build runs the system's ${program}`);
      const stopped = await run("bash", ["--norc", "--noprofile", "-c", `${failing}\n${build}`, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran, Elan_Toolchain: "leanprover/lean4:v4.29.0" } }).then(() => undefined, (error: { code?: number; stderr?: string }) => error);
      assert.equal(stopped?.code, 1, `${program} failing stops the build`);
      assert.match(stopped?.stderr ?? "", /^the environment's variable names can't be read, so elan didn't run and downloaded nothing$/m);
      assert.equal(await stat(ran).then(() => true, () => false), false, `${program} failing: no lake ran`);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a trace of a build shows no value the environment holds for a variable the lines drop or don't use", { skip: skipWithoutShell }, async () => {
  const root = temporary("pdd-kit-lean-trace-");
  try {
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    const { pkg, bin, ran } = await guardedPackage(root, "leanprover/lean4:v4.34.0\n");
    const secrets = { SOME_TOKEN: "token-value-never-traced", Elan_Toolchain: "toolchain-value-never-traced" };
    const { stderr } = await run("sh", ["-xc", guardedBuild, "guard", pkg], { env: { PATH: `${bin}:/usr/bin:/bin`, HOME: root, ELAN_HOME: elanHome, LAKE_RAN: ran, ...secrets } });
    assert.equal(await readFile(ran, "utf8"), ranPinned(elanHome), "the build ran the pinned lake");
    assert.match(stderr, /spelling_names=/, "the trace covers the lines that read the names");
    assert.deepEqual(Object.values(secrets).filter(value => stderr.includes(value)), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("pdd-kit's own Lean runs get the same answer: ELAN_HOME and ELAN_TOOLCHAIN naming the home checked and the pinned toolchain, or why not", async () => {
  const root = temporary("pdd-kit-lean-guard-");
  try {
    const elanHome = join(root, "elan-home");
    await fakeToolchain(elanHome);
    await writeFile(join(root, "lean-toolchain"), "leanprover/lean4:v4.34.0\n");
    // This system's own paths and names: the classifications below run by both systems' rules on every host.
    const hostPath = process.platform === "win32" ? "C:\\Windows\\System32" : "/usr/bin:/bin";
    const ok = await pinnedLeanEnvironment(root, { ELAN_HOME: elanHome, ELAN_TOOLCHAIN: "other", PATH: hostPath, LAKE_OVERRIDE_LEAN: "true", lake_override_lean: "true", Lake_Override_Lean: "true", LEAN_CC: "/other/cc" });
    const bin = join(elanHome, "toolchains", "leanprover--lean4---v4.34.0", "bin");
    assert.ok("env" in ok);
    assert.deepEqual([ok.lake, ok.lean, ok.env.PATH, ok.env.ELAN_HOME, ok.env.ELAN_TOOLCHAIN], [join(bin, `lake${exe}`), join(bin, `lean${exe}`), `${bin}${delimiter}${hostPath}`, elanHome, "leanprover/lean4:v4.34.0"], "the pinned toolchain's own lake and lean, its bin first on PATH, the home checked and the toolchain");
    assert.deepEqual(Object.entries(ok.env).filter(([name]) => ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"].includes(name.toUpperCase())).sort(), [["ELAN", ""], ["LAKE_OVERRIDE_LEAN", "false"], ["LEAN", join(bin, `lean${exe}`)], ["LEAN_SYSROOT", join(elanHome, "toolchains", "leanprover--lean4---v4.34.0")]], "no spelling of an inherited Lake override, only the pinned toolchain's own");
    const normalized = await pinnedLeanEnvironment(root, { ELAN_HOME: `${root}//elan-home/./` });
    assert.ok("env" in normalized && normalized.env.ELAN_HOME === `${elanHome}${sep}` && normalized.lake === join(bin, `lake${exe}`), "the home is checked and exported as one normalized path");
    const fromHome = await pinnedLeanEnvironment(root, { HOME: root });
    assert.ok("problem" in fromHome && fromHome.problem.includes(join(root, ".elan", "toolchains")), "with no ELAN_HOME, HOME's .elan");
    const missing = await pinnedLeanEnvironment(root, { ELAN_HOME: join(root, "empty") });
    assert.ok("problem" in missing && missing.problem.startsWith("Lean 4.34.0 isn't where elan finds it"));
    const relative = "isn't an absolute path on this system";
    // On Linux and macOS, by their rules.
    for (const [env, says] of [[{ ELAN_HOME: "" }, "ELAN_HOME is set but empty"], [{ ELAN_HOME: "elan-home" }, `ELAN_HOME ${relative}`], [{ ELAN_HOME: "C:/elan-home" }, `ELAN_HOME ${relative}`], [{ ELAN_HOME: "\\\\server\\share" }, `ELAN_HOME ${relative}`], [{ ELAN_HOME: "/x/elan-home\n" }, "ELAN_HOME holds a control character"], [{ ELAN_HOME: "/x/elan-home:/usr/bin" }, "ELAN_HOME holds PATH's separator"], [{ HOME: "" }, "ELAN_HOME isn't set and HOME is empty"], [{}, "ELAN_HOME isn't set and HOME is empty"], [{ HOME: "home" }, `HOME ${relative}`]] as const) {
      const refused = await pinnedLeanInstalled(env, "linux");
      assert.ok("problem" in refused && refused.problem.startsWith(says), `${JSON.stringify(env)}: ${"problem" in refused ? refused.problem : "no problem"}`);
    }
    // On Windows, by Windows' rules: a drive's root, or a UNC path with a server and a share, and never a drive-less rooted
    // path or a server alone, which normalizing would turn into one.
    assert.ok("problem" in await pinnedLeanInstalled({ ELAN_HOME: "C:\\elan;C:\\other" }, "win32") && (await pinnedLeanInstalled({ ELAN_HOME: "C:\\elan;C:\\other" }, "win32") as { problem: string }).problem.startsWith("ELAN_HOME holds PATH's separator"));
    for (const [home, absolute] of [["C:\\elan", true], ["C:/elan", true], ["\\\\server\\share\\elan", true], ["\\\\server\\share", true], ["\\\\server", false], ["\\\\server\\", false], ["\\elan", false], ["/elan", false], ["C:elan", false], ["elan", false]] as const) {
      const answer = await pinnedLeanInstalled({ ELAN_HOME: home }, "win32");
      assert.ok("problem" in answer, home);
      assert.equal(answer.problem.startsWith(`ELAN_HOME ${relative}`), !absolute, `${home}: ${answer.problem}`);
    }
    await writeFile(join(root, "lean-toolchain"), "leanprover/lean4:v4.30.0\n");
    const other = await pinnedLeanEnvironment(root, { ELAN_HOME: elanHome });
    assert.ok("problem" in other && other.problem.includes("names leanprover/lean4:v4.30.0, not leanprover/lean4:v4.34.0"));
    await writeFile(join(root, "lean-toolchain"), "leanprover/lean4:v4.30.0\r::error::x\n");
    const hostile = await pinnedLeanEnvironment(root, { ELAN_HOME: elanHome });
    assert.ok("problem" in hostile && hostile.problem.includes("doesn't name leanprover/lean4:v4.34.0") && !hostile.problem.includes("::error::"), "a lean-toolchain that isn't a toolchain name isn't printed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
