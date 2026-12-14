import { personal, temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { delimiter, dirname, join, parse } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { sessionEnvironment } from "../src/session.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { verus as verusBackend, verusCheck, verusCiProve, verusProve, verusRelease } from "../src/backends/verus/index.ts";
import { verusBundle, verusTool, verusToolchain } from "../src/backends/verus/bundle.ts";
import { verusBundleName, verusInstallLines } from "../src/backends/verus/account.ts";
import { findUnzipLines, unzipLine } from "../src/backends/unzip-rules.ts";
import { systemProgramLine } from "../src/backends/verus/system.ts";
import { platformOf, type Artifact } from "../src/backends/install.ts";
import { shArgv, systemEnv, writeStandIn } from "./support/stand-in.ts";
import { shell } from "./support/shell.ts";
import { zip } from "./support/zip.ts";
import { needsNativeAddon } from "./support/native-addon.ts";
import { verusRust, verusRustPin, verusRustSrcPin, verusRustToolsPin } from "../src/backends/verus/release.ts";
import { manifestHashes, rustArchives, rustPinProblems } from "../scripts/rust-pins.ts";

/** The PATH entries that hold no cargo-verus, so a test sees what a sandbox without Verus on its PATH sees. */
/** The folder this machine's Verus bundle unpacks to, such as `verus-x86-linux`. */
const here = `verus-${verusBundleName()}`;

const pathWithoutVerus = () => (process.env.PATH ?? "").split(delimiter).filter(entry => entry && !existsSync(join(entry, "cargo-verus")) && !existsSync(join(entry, "cargo-verus.exe"))).join(delimiter);

/**
 * A stand-in Verus bundle in `directory`: a `verus`, a version.json naming `commit`, and a `cargo-verus` that cargo runs
 * for `cargo verus`. `new --lib <name>` writes a dependency-free library crate, as the real one does with vstd; `verify`
 * prints what it was asked and a result line.
 */
function fakeBundle(directory: string, commit: string = verusRelease.commit) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit, toolchain: "stable-x86_64-unknown-linux-gnu (overridden by environment variable RUSTUP_TOOLCHAIN)" } }));
  writeStandIn(join(directory, "verus"), "#!/bin/sh\necho verus\n");
  writeStandIn(join(directory, "cargo-verus"), `#!/bin/sh
shift
case "$1" in
  new)
    name="$3"; mkdir -p "$name/src"
    printf '[package]\\nname = "%s"\\nversion = "0.1.0"\\nedition = "2021"\\n\\n[dependencies]\\nvstd = "=0.0.0-fake"\\n\\n[package.metadata.verus]\\nverify = true\\n' "$name" > "$name/Cargo.toml"
    printf '/target' > "$name/.gitignore"; echo 'fn foo() {}' > "$name/src/lib.rs"; echo "Created new Verus project at $name" ;;
  verify) echo "fake verus verify $* target=\${CARGO_TARGET_DIR:-none}"; echo "verification results:: 0 verified, 0 errors" ;;
esac
`);
}

test("the check in a fresh shell uses the archived cargo-verus and its own Rust, not the host's cargo", { skip: process.platform === "win32" }, () => {
  const tools = temporary("pdd-kit-verus-fresh-");
  const home = join(tools, "verus", verusRelease.version);
  const bundle = join(home, ".verus", here);
  const rust = join(tools, "rust", verusRust.version);
  mkdirSync(bundle, { recursive: true });
  mkdirSync(join(rust, "bin"), { recursive: true });
  for (const dir of [home, rust]) writeFileSync(join(dir, "pdd-kit-build.json"), "{}");
  writeStandIn(join(tools, "cargo"), "#!/bin/sh\nexit 23\n");
  writeStandIn(join(rust, "bin", "cargo"), "#!/bin/sh\necho \"$RUSTUP_HOME $RUSTUP_TOOLCHAIN $RUSTUP_AUTO_INSTALL\"\n");
  writeStandIn(join(bundle, "cargo-verus"), "#!/bin/sh\n[ \"$1 $2\" = 'verus verify' ] && cargo\n");
  const env = { ...process.env, PATH: `${tools}:/usr/bin:/bin`, PDD_KIT_TOOLS_HOME: tools };
  const result = execFileSync("/bin/sh", verusCheck.argv.slice(1), { env, encoding: "utf8" });
  assert.equal(result.trim(), `${join(rust, "rustup")} ${verusToolchain} 0`);
});

test("the Windows check puts the archive's drive paths on sh's PATH and names its z3.exe", async () => {
  const root = temporary("pdd-kit-verus-drive-");
  const tools = join(root, "tool cache");
  const home = join(tools, "verus", verusRelease.version);
  const bundle = join(home, ".verus", here);
  const rust = join(tools, "rust", verusRust.version);
  mkdirSync(bundle, { recursive: true });
  mkdirSync(join(rust, "bin"), { recursive: true });
  mkdirSync(join(rust, "rustup"));
  for (const dir of [home, rust]) writeFileSync(join(dir, "pdd-kit-build.json"), "{}");
  writeStandIn(join(root, "cargo"), "#!/bin/sh\nexit 23\n");
  const windows = process.platform === "win32";
  const cargo = '#!/bin/sh\n[ "$RUSTUP_HOME" -ef "$EXPECTED_HOME" ] && [ "$VERUS_Z3_PATH" -ef "$EXPECTED_Z3" ] && echo "$RUSTUP_TOOLCHAIN $RUSTUP_AUTO_INSTALL"\n';
  writeStandIn(join(rust, "bin", "cargo"), cargo);
  if (!windows) writeStandIn(join(rust, "bin", "cargo.exe"), cargo);
  writeStandIn(join(bundle, windows ? "cargo-verus" : "cargo-verus.exe"), `#!/bin/sh\n[ "$1 $2" = 'verus verify' ] && cargo\n`);
  const z3 = join(bundle, "z3.exe");
  writeFileSync(z3, "", { mode: 0o755 });
  const check = verusCheck.argv[2]!;
  const drive = `system_run() {
    case "$1" in
      uname) echo MINGW64_NT ;;
      cygpath) [ "$2" = -u ] && printf '%s\\n' "$DRIVE\${4#D:}" ;;
    esac
  }`;
  const env = { ...systemEnv(), PATH: [root, systemEnv().PATH].join(delimiter), PDD_KIT_TOOLS_HOME: windows ? tools : "D:/tool cache", EXPECTED_Z3: z3, EXPECTED_HOME: join(rust, "rustup") };
  const result = await shell('eval "$CHECK"', { shell: "sh", env, vars: { CHECK: windows ? check : check.replace(systemProgramLine, drive), DRIVE: root } });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stdout.trim(), `${verusToolchain} 0`);
});

test("a legacy bundle can be reused at its pin but missing build metadata never passes a staged install", async () => {
  const stage = temporary("pdd-kit-verus-stage-");
  fakeBundle(join(stage, ".verus", here));
  assert.equal(await verusTool.installed(stage, AbortSignal.timeout(1000)), false);
});

const otherCommit = "0123456789abcdef0123456789abcdef01234567";

/**
 * rustup's home, kept when a test moves HOME, so rustup still finds its toolchains; and Cargo's, the runner's CARGO_HOME
 * when it names one, else one of this file's own, never the person's ~/.cargo, whose configuration would reach the tests.
 */
const rustHomes = { RUSTUP_HOME: personal.rustup, CARGO_HOME: process.env.CARGO_HOME || join(temporary("pdd-kit-cargo-home-"), ".cargo") };

/** `body` with HOME and PATH set as given, and process.env restored after. On Windows, where os.homedir() reads USERPROFILE, HOME's folder is USERPROFILE's too. */
async function withEnv<T>(env: Record<string, string | undefined>, body: () => Promise<T>): Promise<T> {
  const saved = { ...process.env };
  const home = process.platform === "win32" && "HOME" in env ? { USERPROFILE: env.HOME } : {};
  for (const [name, value] of Object.entries({ ...rustHomes, ...env, ...home })) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  try {
    return await body();
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
  }
}

/** git in `cwd`, as a machine with no settings of its own runs it: a Windows one's core.autocrlf would check the host's files out with CRLF. */
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" });

/** A host project with a Cargo workspace at its root, committed, and a linked worktree of it. */
function hostWithWorktree(root: string) {
  const main = join(root, "inventory");
  mkdirSync(join(main, "app", "src"), { recursive: true });
  writeFileSync(join(main, "Cargo.toml"), "[workspace]\nresolver = \"2\"\nmembers = [\"app\"]\n");
  writeFileSync(join(main, "app", "Cargo.toml"), "[package]\nname = \"app\"\nversion = \"0.1.0\"\nedition = \"2021\"\n");
  writeFileSync(join(main, "app", "src", "main.rs"), "fn main() {}\n");
  writeFileSync(join(main, ".gitignore"), ".verus/\n");
  git(main, "init", "-q");
  git(main, "add", "-A");
  git(main, "commit", "-qm", "host");
  const worktree = join(root, "runs", "run-1a2b");
  git(main, "worktree", "add", "-q", "-b", "build", worktree);
  return { main, worktree };
}

const signal = () => AbortSignal.timeout(120_000);

// A build's sandbox PATH had no Verus on it: `cargo verus` and pdd-kit's own report and trust tools failed with
// "no such command: `verus`", while the pinned bundle sat ignored in the project and in ~/.local/verus.
test("pdd-kit's Verus tools find the pinned bundle off PATH: pdd-kit's tools folder, the main checkout's .verus from a build's worktree, or ~/.local/verus, never one of another release", async () => {
  const root = temporary("pdd-kit-verus-path-");
  try {
    const { main, worktree } = hostWithWorktree(root);
    const home = join(root, "home");
    const tools = join(root, "tools");
    fakeBundle(join(home, ".local", "verus", here), otherCommit);
    mkdirSync(join(worktree, "verified", "verus", "src"), { recursive: true });
    writeFileSync(join(worktree, "verified", "verus", "Cargo.toml"), "[package]\nname = \"v\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n[package.metadata.verus]\nverify = true\n\n[workspace]\n");
    writeFileSync(join(worktree, "verified", "verus", "src", "lib.rs"), "");
    const report = () => withEnv({ HOME: home, PATH: pathWithoutVerus(), PDD_KIT_TOOLS_HOME: tools, CARGO_TARGET_DIR: join(root, "target") }, async () => {
      const out: string[] = [];
      await runTool("verus", "report", ["--crate", join(worktree, "verified", "verus")], { out: text => out.push(text), err: text => out.push(text) }, signal());
      return out.join("");
    });

    assert.match(await report(), /no such command: `verus`/, "a bundle of another release is not the pinned Verus");
    fakeBundle(join(home, ".local", "verus", here));
    const found = await report();
    assert.match(found, /\nexit 0\n/, "the machine's pinned bundle");
    assert.doesNotMatch(found, /no such command/);

    rmSync(join(home, ".local"), { recursive: true });
    fakeBundle(join(main, ".verus", here));
    assert.ok(!existsSync(join(worktree, ".verus")), "the worktree has none of the ignored files");
    assert.doesNotMatch(await report(), /no such command/, "the main checkout's bundle, found from its linked worktree");

    rmSync(join(main, ".verus"), { recursive: true });
    fakeBundle(join(tools, "verus", verusRelease.version, ".verus", here));
    assert.doesNotMatch(await report(), /no such command/, "the copy pdd-kit installed in its tools folder");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release", async () => {
  const root = temporary("pdd-kit-verus-session-");
  try {
    const { main, worktree } = hostWithWorktree(root);
    const home = join(root, "home");
    const tools = join(root, "tools");
    // Every session also puts pdd-kit's own bin folder on PATH, for the shell's `pdd-kit`; this test reads Verus's place.
    const ownBin = join(import.meta.dirname, "..", "bin");
    const start = async (path: string) => {
      const { pathPrepend } = await sessionEnvironment({ cwd: worktree, env: { PATH: path, PDD_KIT_TOOLS_HOME: tools }, home });
      assert.equal(pathPrepend.at(-1), ownBin, "pdd-kit's own bin folder is on PATH");
      return pathPrepend.slice(0, -1);
    };
    const other = join(root, "other-verus");
    fakeBundle(other, otherCommit);
    const plain = `${other}${delimiter}${pathWithoutVerus()}`;
    assert.deepEqual(await start(plain), [], "with no pinned Verus anywhere, no Verus folder goes on PATH");

    // A repository can hold a .verus whose version.json names the pinned commit: its programs never go on PATH.
    fakeBundle(join(main, ".verus", here));
    fakeBundle(join(worktree, ".verus", here));
    assert.deepEqual(await start(plain), [], "a project's own .verus, or its main checkout's, never goes on PATH");
    const listed = join(root, "listed", here);
    fakeBundle(listed);
    assert.deepEqual(await start(`${listed}${delimiter}${plain}`), [], "nor one PATH already names, which stays where it is");

    const machine = join(home, ".local", "verus", here);
    fakeBundle(machine);
    assert.deepEqual(await start(plain), [machine], "the machine's bundle goes ahead of another release on PATH");
    const installed = join(tools, "verus", verusRelease.version, ".verus", here);
    fakeBundle(installed);
    assert.deepEqual(await start(plain), [installed], "and pdd-kit's own install before it");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("without the pinned Verus, a session reads no VERUS_Z3_PATH from the environment it is given", async () => {
  const root = temporary("pdd-kit-verus-session-");
  const env: NodeJS.ProcessEnv = { PDD_KIT_TOOLS_HOME: join(root, "tools") };
  Object.defineProperty(env, "VERUS_Z3_PATH", { enumerable: true, get: () => { throw new Error("VERUS_Z3_PATH was read"); } });
  const { pathPrepend, env: variables } = await sessionEnvironment({ cwd: root, env, home: join(root, "home") });
  assert.deepEqual(pathPrepend, [join(import.meta.dirname, "..", "bin")]);
  assert.deepEqual(variables, {});
});

// The build's first task spent its attempts writing the crate by trial; and a fan-out's builds each wrote their own specs
// of the same outside types into one crate, which the verifier then refused once two of them merged.
test("scaffold sets the host's own crate up in place from what the installed cargo verus new writes, in a build's worktree: the manifest and the one spec module, nothing under verified/, no trust list, no toolchain file, and the host's workspace as it is", { skip: needsNativeAddon }, async () => {
  const root = temporary("pdd-kit-verus-scaffold-");
  try {
    const { main, worktree } = hostWithWorktree(root);
    const home = join(root, "home");
    fakeBundle(join(home, ".local", "verus", here));
    const scaffold = () => withEnv({ HOME: home, PATH: pathWithoutVerus(), PDD_KIT_TOOLS_HOME: join(root, "tools"), CARGO_TARGET_DIR: join(root, "target") }, async () => {
      const out: string[] = [];
      const code = await runTool("verus", "scaffold", ["--crate", join(worktree, "app")], { out: text => out.push(text), err: text => out.push(text) }, signal());
      return { code, out: out.join("") };
    });
    const before = readdirSync(worktree).sort();
    const made = await scaffold();
    assert.equal(made.code, 0, made.out);
    const manifest = readFileSync(join(worktree, "app", "Cargo.toml"), "utf8");
    assert.match(manifest, /\[dependencies\]\nvstd = "=0\.0\.0-fake"\n/, "the vstd line the installed tool writes, never one written by hand");
    assert.match(manifest, /\[package\.metadata\.verus\]\nverify = true\n/);
    assert.match(manifest, /\[lints\.rust\]\nunexpected_cfgs = \{ level = "warn", check-cfg = \['cfg\(verus_only\)', 'cfg\(verus_keep_ghost\)', 'cfg\(pdd_refute, values\(any\(\)\)\)'\] \}\n/);
    assert.equal(readFileSync(join(worktree, "app", "src", "main.rs"), "utf8"), "#[cfg(verus_only)]\nmod verus_specs;\n\nfn main() {}\n", "a binary-only crate's root declares it");
    assert.match(readFileSync(join(worktree, "app", "src", "verus_specs.rs"), "utf8"), /^\/\/! The crate's one spec module, compiled only by the verifier/);
    assert.deepEqual(readdirSync(worktree).sort(), before, "nothing new beside the crate: no verified/, no trust list, no toolchain file, no trust check");
    assert.equal(readFileSync(join(worktree, "Cargo.toml"), "utf8"), readFileSync(join(main, "Cargo.toml"), "utf8"), "the host's workspace manifest is untouched");
    assert.match(made.out, /\$ cargo verus verify --fwd-verus-args-to roots .*\nexit 0\n.*verification results:: 0 verified, 0 errors/);

    const again = await scaffold();
    assert.match(again.out, /Everything scaffold writes was there already\./);
    assert.equal(readFileSync(join(worktree, "app", "Cargo.toml"), "utf8"), manifest);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the Verus installer selects each platform's authenticated GitHub release archive and unpacks it at the tool root", () => {
  const table = verusTool.artifacts!();
  assert.equal(new URL(table.base).origin, "https://github.com");
  assert.equal(table.signIn, "github");
  for (const platform of ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64", "win32-arm64"] as const) {
    const archive = table.files[platform] as Artifact;
    assert.equal(archive.file, `verus-${verusRelease.version}-${platform}.zip`);
    assert.equal(archive.into, ".");
  }
});

test("the independent Verus bootstrap selects the upstream bundle and checksum for the target platform", () => {
  assert.deepEqual([verusBundleName("darwin", "arm64"), verusBundleName("darwin", "x64"), verusBundleName("linux", "arm64"), verusBundleName("win32", "x64")], ["arm64-macos", "x86-macos", "arm64-linux", "x86-win"], "the folder each zip unpacks to");
  const lines = verusInstallLines(verusRelease);
  const probe = lines.findIndex(line => line.startsWith("system="));
  assert.ok(probe > 0 && lines[probe + 1]!.startsWith("case \"$system\" in "), "the machine is read once, before anything is downloaded");
  const pick = (system: string) => {
    try {
      return execFileSync("sh", ["-c", [...lines.slice(0, probe), `system='${system}'`, lines[probe + 1]!, 'printf "%s %s" "$bundle" "$pinned"'].join("\n")], { encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      return `exit ${(error as { status: number }).status}: ${String((error as { stderr: Buffer }).stderr)}`;
    }
  };
  for (const [system, platform, bundle] of [
    ["Linux-x86_64", "linux-x64", "x86-linux"], ["Linux-aarch64", "linux-arm64", "arm64-linux"],
    ["Darwin-arm64", "darwin-arm64", "arm64-macos"], ["Darwin-x86_64", "darwin-x64", "x86-macos"],
    ["MINGW64_NT-10.0-26100-x86_64", "win32-x64", "x86-win"], ["MSYS_NT-10.0-26100-x86_64", "win32-x64", "x86-win"],
    // Git for Windows on an ARM64 Windows runs as x86_64, and its uname -s ends in -ARM64, as a windows-11-arm runner prints it.
    ["MINGW64_NT-10.0-26200-ARM64-x86_64", "win32-arm64", "arm64-win"], ["MINGW64_NT-10.0-26200-aarch64", "win32-arm64", "arm64-win"],
  ] as const) assert.equal(pick(system), `${bundle} ${verusRelease.sha256[platform]}`, system);
  const platforms = "linux-x64 with glibc, linux-arm64 with glibc, darwin-arm64, darwin-x64, win32-x64, win32-arm64";
  assert.equal(pick("FreeBSD-amd64"), `exit 1: Verus ${verusRelease.version} has no build for this machine (FreeBSD-amd64), so nothing was installed: pdd-kit installs it on ${platforms}\n`);
  // A Linux whose C library is musl, which uname names as it names a glibc one: the release has no bundle for it.
  assert.equal(pick("Linux-x86_64-musl"), `exit 1: Verus ${verusRelease.version} has no build for this machine (Linux-x86_64-musl), so nothing was installed: pdd-kit installs it on ${platforms}\n`);
  const named = (platform: string) => {
    const fix = verusInstallLines(verusRelease, platform);
    try {
      return execFileSync("sh", ["-c", [...fix.slice(0, probe), "system='MINGW64_NT-10.0-26200-ARM64-x86_64'", fix[probe + 1]!, 'printf "%s %s" "$bundle" "$pinned"'].join("\n")], { encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      return `exit ${(error as { status: number }).status}: ${String((error as { stderr: Buffer }).stderr)}`;
    }
  };
  assert.equal(named("win32-x64"), `x86-win ${verusRelease.sha256["win32-x64"]}`);
  assert.equal(named("freebsd-x64"), `exit 1: Verus ${verusRelease.version} has no build for freebsd-x64, so nothing was installed: pdd-kit installs it on ${platforms}\n`);
  assert.equal(named("linux-x64-musl"), `exit 1: Verus ${verusRelease.version} has no build for linux-x64-musl, so nothing was installed: pdd-kit installs it on ${platforms}\n`);
});

/** A release zip of `version` as GitHub serves it, holding this machine's bundle folder with an executable verus and its version.json. */
const releaseZip = (version: string) => zip([
  { name: `${here}/`, mode: 0o40755 },
  { name: `${here}/verus`, content: "#!/bin/sh\necho verus\n", mode: 0o100755 },
  { name: `${here}/version.json`, content: JSON.stringify({ verus: { version, commit: verusRelease.commit } }) },
]);

test("the independent Verus bootstrap checks the zip's SHA-256 before it unpacks anything, unpacks it outside the checkout and every trusted folder, and only then moves it into pdd-kit's tools folder, marked as PDD Kit's install", () => {
  const root = temporary("pdd-kit-verus-install-");
  try {
    const version = "0.2099.01.01.0000000";
    const archive = releaseZip(version);
    mkdirSync(join(root, "releases", "release", version), { recursive: true });
    writeFileSync(join(root, "releases", "release", version, `verus-${version}-${verusBundleName()}.zip`), archive);
    mkdirSync(join(root, "releases", "release", verusRelease.version), { recursive: true });
    writeFileSync(join(root, "releases", "release", verusRelease.version, `verus-${verusRelease.version}-${verusBundleName()}.zip`), archive);
    const project = join(root, "project");
    mkdirSync(project);
    const tools = join(root, "tools");
    const work = join(root, "tmp");
    mkdirSync(work);
    const env = { PATH: process.env.PATH ?? "", HOME: root, TMPDIR: work, PDD_KIT_TOOLS_HOME: tools, VERUS_RELEASES_URL: `file://${join(root, "releases")}` };
    const run = (script: string | readonly string[], extra: Record<string, string> = {}) => {
      const [program, ...args] = typeof script === "string" ? ["sh", "-c", script] : script;
      try {
        execFileSync(program!, args, { cwd: project, env: { ...env, ...extra }, stdio: "pipe" });
        return { code: 0, err: "" };
      } catch (error) {
        return { code: (error as { status: number }).status, err: String((error as { stderr: Buffer }).stderr) };
      }
    };
    // The pinned release's own install, against a zip that isn't the one pdd-kit pins: refused before anything is unpacked.
    const refused = run(verusBundle.argv);
    assert.equal(refused.code, 1, refused.err);
    assert.match(refused.err, new RegExp(`verus-${verusRelease.version.replaceAll(".", "\\.")}-${verusBundleName()}\\.zip has SHA-256 ${createHash("sha256").update(archive).digest("hex")}, not the ${(verusRelease.sha256 as Record<string, string>)[platformOf()]} pdd-kit pins, so nothing was installed`));
    assert.ok(!existsSync(tools), "nothing in pdd-kit's tools folder");
    assert.deepEqual(readdirSync(project), [], "nothing in the checkout");
    assert.deepEqual(readdirSync(work), [], "and its own folder removed");
    // The same script for a release whose pin is this zip's: unpacked, then moved into the tools folder.
    const release = { version, sha256: { [platformOf()]: createHash("sha256").update(archive).digest("hex") } };
    const installed = run(verusInstallLines(release).join("\n"));
    assert.equal(installed.code, 0, installed.err);
    assert.ok(statSync(join(tools, "verus", version, ".verus", here, "verus")).isFile());
    if (process.platform !== "win32") assert.equal(statSync(join(tools, "verus", version, ".verus", here, "verus")).mode & 0o777, 0o755, "the bundle's programs keep the modes the zip gives them");
    assert.deepEqual(readdirSync(join(tools, "verus", version)).sort(), [".pdd-kit-tool.json", ".verus"], "the folder holds the bundle and the mark, and nothing of the download");
    // The mark `pdd-kit uninstall --purge` removes a tool's folder by, as every install of PDD Kit's leaves one, with an
    // id of its own.
    const mark = JSON.parse(readFileSync(join(tools, "verus", version, ".pdd-kit-tool.json"), "utf8")) as { id: string };
    assert.deepEqual({ ...mark, id: "" }, { tool: "verus", version, id: "" });
    assert.match(mark.id, /^[0-9a-f]{32}$/);
    assert.deepEqual(readdirSync(project), [], "still nothing in the checkout");
    assert.deepEqual(readdirSync(work), []);
    // A tools folder that can't be made stops the install, and nothing lands in the checkout.
    writeFileSync(join(root, "a-file"), "");
    const blocked = run(verusInstallLines(release).join("\n"), { PDD_KIT_TOOLS_HOME: join(root, "a-file") });
    assert.notEqual(blocked.code, 0);
    // A folder that was there before, such as a Verus someone put there by hand, gets the release and stays unmarked.
    const before = join(root, "tools-3", "verus", version);
    mkdirSync(join(before, ".verus"), { recursive: true });
    const over = run(verusInstallLines(release).join("\n"), { PDD_KIT_TOOLS_HOME: join(root, "tools-3") });
    assert.equal(over.code, 0, over.err);
    assert.ok(statSync(join(before, ".verus", here, "verus")).isFile());
    assert.deepEqual(readdirSync(before), [".verus"], "no mark on a folder the install didn't make");
    assert.deepEqual(readdirSync(project), [], "nothing in the checkout when the tools folder can't be made");
    const oneLine = run(verusInstallLines(release).join("; "), { PDD_KIT_TOOLS_HOME: join(root, "tools-2") });
    assert.equal(oneLine.code, 0, oneLine.err);
    assert.ok(statSync(join(root, "tools-2", "verus", version, ".verus", here, "verus")).isFile());
    const second = JSON.parse(readFileSync(join(root, "tools-2", "verus", version, ".pdd-kit-tool.json"), "utf8")) as { id: string };
    assert.deepEqual({ ...second, id: "" }, { tool: "verus", version, id: "" });
    assert.notEqual(second.id, mark.id, "each install's mark has an id of its own");
    // Installing again over PDD Kit's own folder repairs it under a new id, so an uninstall that listed the old one
    // while the repair ran keeps the repaired bundle. A mark that names another version isn't PDD Kit's, and stays.
    writeFileSync(join(tools, "verus", version, ".verus", here, "verus"), "broken\n");
    const repaired = run(verusInstallLines(release).join("\n"));
    assert.equal(repaired.code, 0, repaired.err);
    assert.notEqual(readFileSync(join(tools, "verus", version, ".verus", here, "verus"), "utf8"), "broken\n");
    const again = JSON.parse(readFileSync(join(tools, "verus", version, ".pdd-kit-tool.json"), "utf8")) as { id: string };
    assert.deepEqual({ ...again, id: "" }, { tool: "verus", version, id: "" });
    assert.notEqual(again.id, mark.id, "a repair gets an id of its own");
    // The mark pdd-kit's own install of the tool writes (pinnedToolHome) is PDD Kit's record too.
    const core = `${JSON.stringify({ tool: "verus", version, id: randomUUID() })}\n`;
    writeFileSync(join(root, "tools-2", "verus", version, ".pdd-kit-tool.json"), core);
    assert.equal(run(verusInstallLines(release).join("\n"), { PDD_KIT_TOOLS_HOME: join(root, "tools-2") }).code, 0);
    assert.notEqual(readFileSync(join(root, "tools-2", "verus", version, ".pdd-kit-tool.json"), "utf8"), core, "repaired under a new id");
    // Only a mark that is PDD Kit's whole record for this version, as an install writes it, makes the folder PDD Kit's.
    const record = (more: string) => `{"tool":"verus","version":"${version}","id":"0123abcd"${more}}`;
    for (const foreign of [
      `${JSON.stringify({ tool: "verus", version: "0.1", id: "theirs" })}\n`,
      `${JSON.stringify({ tool: "verus", version: "0.1", id: "theirs", previous: { tool: "verus", version, id: "0123abcd" } })}\n`,
      `${record(`,"version":"0.1"`)}\n`,
      `${record("")}\n{"note":"a second line"}\n`,
    ]) {
      writeFileSync(join(root, "tools-2", "verus", version, ".pdd-kit-tool.json"), foreign);
      assert.equal(run(verusInstallLines(release).join("\n"), { PDD_KIT_TOOLS_HOME: join(root, "tools-2") }).code, 0);
      assert.equal(readFileSync(join(root, "tools-2", "verus", version, ".pdd-kit-tool.json"), "utf8"), foreign, foreign);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

/** A zip holding `ok.txt`, and two entries that would land outside the folder it unpacks into: one that climbs out with `..`, and one with an absolute path. */
const slipZip = (token: string) => zip([
  { name: "inside/", mode: 0o40755 },
  { name: "inside/ok.txt", content: "inside\n" },
  { name: `../../../climbed-${token}.txt`, content: "outside\n" },
  { name: `/absolute-${token}.txt`, content: "outside\n" },
]);

test("the independent Verus bootstrap unpacks its zip with the system's own unzip, else under Git for Windows with Windows' own tar.exe, else stops saying what to do; neither unpacks an entry outside the folder, and tar refuses one that climbs out", async () => {
  const lines = verusInstallLines(verusRelease);
  const unpacking = [...findUnzipLines(), unzipLine('"$zip"', '"$work/.verus"')];
  const at = lines.indexOf(unpacking[0]!);
  assert.deepEqual(lines.slice(at, at + unpacking.length), unpacking, "the install unpacks with the shared lines");
  assert.ok(at > lines.findIndex(line => line.includes("not the $pinned pdd-kit pins")), "only after the SHA-256 check");
  const root = temporary("pdd-kit-verus-unzip-");
  try {
    const token = randomUUID();
    const good = join(root, "good.zip");
    writeFileSync(good, zip([{ name: "inside/", mode: 0o40755 }, { name: "inside/ok.txt", content: "inside\n" }]));
    const slip = join(root, "slip.zip");
    writeFileSync(slip, slipZip(token));
    // The unpack line with each unpacker this machine has, named as the lines before it find it.
    const unpack = async (presets: { unzip_program: string; unzip_tar: string }, archive: string, work: string) => {
      mkdirSync(work);
      return await shell('eval "$UNPACK"', { shell: "sh", options: ["-eu"], vars: { UNPACK: `${systemProgramLine}\n${unpacking.at(-1)!}`, ...presets, zip: archive, work } });
    };
    const found = async (script: string) => (await shell(script, { shell: "sh" })).stdout.trim();
    const unpackers: [string, { unzip_program: string; unzip_tar: string }][] = [];
    const unzipProgram = await found(`${systemProgramLine}; system_program unzip || :`);
    if (unzipProgram) unpackers.push(["unzip", { unzip_program: unzipProgram, unzip_tar: "" }]);
    if (process.platform === "win32") unpackers.push(["Windows' tar", { unzip_program: "", unzip_tar: `${await found(`${systemProgramLine}; system_run cygpath -u -S`)}/tar.exe` }]);
    assert.ok(unpackers.length > 0, "this machine has an unpacker to test");
    // The folders the zip with entries that climb out was unpacked into, where its entries may land.
    const slipped: string[] = [];
    for (const [name, presets] of unpackers) {
      const into = join(root, `${name.replace(/\W/g, "-")}-good`);
      const unpacked = await unpack(presets, good, into);
      assert.equal(unpacked.code, 0, `${name}: ${unpacked.stderr}`);
      assert.equal(readFileSync(join(into, ".verus", "inside", "ok.txt"), "utf8"), "inside\n", name);
      const slipInto = join(root, `${name.replace(/\W/g, "-")}-slip`);
      const climbed = await unpack(presets, slip, slipInto);
      if (presets.unzip_tar) assert.notEqual(climbed.code, 0, `${name} refuses the entry that climbs out, and the install stops`);
      slipped.push(join(slipInto, ".verus"));
      const outside = (readdirSync(root, { recursive: true }) as string[]).map(file => join(root, file)).filter(file => file.includes(token) && !slipped.some(folder => file.startsWith(folder)));
      assert.deepEqual(outside, [], `${name}: no entry lands outside the folder`);
      for (const escaped of [join(dirname(root), `climbed-${token}.txt`), join(parse(root).root, `absolute-${token}.txt`)]) assert.ok(!existsSync(escaped), `${name}: ${escaped}`);
    }
    // A shell function named unzip, which `command -v` names before the program, is never what unpacks the zip.
    const shadowed = join(root, "shadowed");
    mkdirSync(shadowed);
    const mark = join(root, "function-ran");
    const system = (await found("printf '%s-%s' \"$(uname -s)\" \"$(uname -m)\"")) || "unknown";
    const withFunction = await shell('unzip() { echo ran >> "$MARK"; }; eval "$FIND"; eval "$UNPACK"', { shell: "sh", options: ["-eu"], vars: { FIND: [systemProgramLine, ...findUnzipLines()].join("\n"), UNPACK: unpacking.at(-1)!, MARK: mark, system, zip: good, work: shadowed } });
    assert.ok(!existsSync(mark), "the function never ran");
    if (unzipProgram) {
      assert.equal(withFunction.code, 0, withFunction.stderr);
      assert.equal(readFileSync(join(shadowed, ".verus", "inside", "ok.txt"), "utf8"), "inside\n", "the system's unzip unpacked it");
    }
    // With neither, nothing is unpacked, and the install says what to do: under Git for Windows where each comes from,
    // elsewhere to install unzip.
    for (const [system, says] of [
      ["MINGW64_NT-10.0-26100-x86_64", "there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\n"],
      ["Linux-x86_64", "there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\n"],
    ] as const) {
      const work = join(root, `neither-${system}`);
      mkdirSync(work);
      const neither = await shell('eval "$UNPACK"', { shell: "sh", options: ["-eu"], vars: { UNPACK: `${systemProgramLine}\n${unpacking.at(-1)!}`, unzip_program: "", unzip_tar: "", system, zip: good, work } });
      assert.equal(neither.code, 1, neither.stderr);
      assert.equal(neither.stderr, says, system);
      assert.ok(!existsSync(join(work, ".verus")), `${system}: nothing unpacked`);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the independent Verus bootstrap, run whole, lands no entry of a zip whose pin is its own outside the bundle's folder: neither one that climbs out with `..` nor one with an absolute path", () => {
  const root = temporary("pdd-kit-verus-zip-slip-");
  try {
    const version = "0.2099.01.01.0000000";
    const token = randomUUID();
    const archive = zip([
      { name: `${here}/`, mode: 0o40755 },
      { name: `${here}/verus`, content: "#!/bin/sh\necho verus\n", mode: 0o100755 },
      { name: `${here}/version.json`, content: JSON.stringify({ verus: { version, commit: verusRelease.commit } }) },
      { name: `../../../climbed-${token}.txt`, content: "outside\n" },
      { name: `/absolute-${token}.txt`, content: "outside\n" },
    ]);
    mkdirSync(join(root, "releases", "release", version), { recursive: true });
    writeFileSync(join(root, "releases", "release", version, `verus-${version}-${verusBundleName()}.zip`), archive);
    const tools = join(root, "tools");
    const work = join(root, "tmp");
    mkdirSync(work);
    const release = { version, sha256: { [platformOf()]: createHash("sha256").update(archive).digest("hex") } };
    const [program, ...args] = shArgv(["sh", "-c", verusInstallLines(release).join("\n")], root);
    let err = "";
    try {
      execFileSync(program!, args, { cwd: root, env: { PATH: process.env.PATH ?? "", HOME: root, TMPDIR: work, PDD_KIT_TOOLS_HOME: tools, VERUS_RELEASES_URL: pathToFileURL(join(root, "releases")).href }, stdio: "pipe" });
    } catch (error) {
      err = String((error as { stderr: Buffer }).stderr);
    }
    const bundle = join(tools, "verus", version, ".verus");
    const outside = (readdirSync(root, { recursive: true }) as string[]).map(file => join(root, file)).filter(file => file.includes(token) && !file.startsWith(bundle));
    assert.deepEqual(outside, [], `no entry lands outside the bundle's folder: ${err}`);
    for (const escaped of [join(dirname(root), `climbed-${token}.txt`), join(parse(root).root, `absolute-${token}.txt`)]) assert.ok(!existsSync(escaped), escaped);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the CI step and prove run no Verus or cargo of the shell's own, and the setup's ready check runs no program of the release or the project: it is ready exactly when the pinned release is in pdd-kit's tools folder and a crate is set up for Verus", () => {
  for (const [name, script] of [["the CI step", verusCiProve.argv[2]!], ["prove", verusProve.argv[2]!]] as const) {
    assert.doesNotMatch(script, /cargo verus|^PATH=|\bverus --version/m, `${name}: nothing runs Verus but the trust check`);
  }
  const ready = verusBackend.setup.ready.argv[2]!;
  assert.doesNotMatch(ready, /cargo|verus --|"\$v\/verus"(?! *\])|\bPATH=/, "the ready check runs neither Verus nor cargo, and changes no PATH");
  const root = temporary("pdd-kit-verus-ready-");
  try {
    const checkout = join(root, "checkout");
    mkdirSync(checkout);
    execFileSync("git", ["init", "-q", checkout]);
    const tools = join(root, "tools");
    const bundle = join(tools, "verus", verusRelease.version, ".verus", here);
    // The release's verus leaves a mark when anything runs it, which the ready check never does.
    const marker = join(root, "ran");
    const place = (commit: string) => {
      mkdirSync(bundle, { recursive: true });
      writeFileSync(join(bundle, "verus"), "#!/bin/sh\ntouch \"$MARKER\"\n", { mode: 0o755 });
      writeFileSync(join(bundle, "version.json"), JSON.stringify({ verus: { version: verusRelease.version, commit } }));
    };
    const run = () => {
      try {
        execFileSync("sh", ["-c", ready], { cwd: checkout, env: { ...systemEnv(), HOME: root, PDD_KIT_TOOLS_HOME: tools, MARKER: marker }, stdio: "pipe" });
        return { code: 0, err: "" };
      } catch (error) {
        return { code: (error as { status: number }).status, err: String((error as { stderr: Buffer }).stderr) };
      }
    };
    let result = run();
    assert.equal(result.code, 1);
    assert.match(result.err, /isn't in pdd-kit's tools folder .*: install it with the Verus install step/);
    place("0".repeat(40));
    result = run();
    assert.equal(result.code, 1);
    assert.match(result.err, /isn't the Verus .* pdd-kit pins \(its version\.json names another commit/);
    place(verusRelease.commit);
    result = run();
    assert.equal(result.code, 1);
    assert.match(result.err, /no crate sets \[package\.metadata\.verus\] yet: run pdd-kit tool verus scaffold --crate <dir>/);
    mkdirSync(join(checkout, "backend"));
    writeFileSync(join(checkout, "backend", "Cargo.toml"), "[package]\nname = \"backend\"\n\n[package.metadata.verus]\nverify = true\n");
    execFileSync("git", ["add", "backend/Cargo.toml"], { cwd: checkout });
    result = run();
    assert.equal(result.code, 0, result.err);
    assert.ok(!existsSync(marker), "nothing of the release ran");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("every Rust pin is of the one Rust release Verus runs on: each archive's URL names its version and its date's folder, the channel manifest its version, and each toolchain its version", () => {
    const archives = [...verusRustPin.components, ...verusRustPin.windows.components, verusRustSrcPin, ...verusRustToolsPin.components];
    assert.equal(archives.length, 9, "rustc, cargo and rust-std for Linux and Windows, rust-src, rustfmt and clippy");
    const version = verusRust.version.replaceAll(".", "\\.");
    for (const archive of archives) assert.match(archive.url, new RegExp(`^https://static\\.rust-lang\\.org/dist/${verusRust.date}/[a-z-]+-${version}(?:-[a-z0-9_]+(?:-[a-z0-9_]+)*)?\\.tar\\.gz$`), archive.url);
    assert.equal(verusRustToolsPin.channel.url, `https://static.rust-lang.org/dist/channel-rust-${verusRust.version}.toml`);
    for (const toolchain of [verusRustPin.toolchain, verusRustPin.windows.toolchain]) assert.ok(toolchain.startsWith(`${verusRust.version}-`), toolchain);
});

test("the Rust pins' CI check reads each archive's SHA-256 from the release's channel manifest, and names an archive whose pinned hash the manifest doesn't list, or whose URL it lists none for", () => {
    const archives = rustArchives();
    assert.equal(archives.length, 9);
    const table = (archive: { url: string }, hash: string) => `[pkg.p.target.t]\navailable = true\nurl = "${archive.url}"\nhash = "${hash}"\nxz_url = "${archive.url.replace(/gz$/, "xz")}"\nxz_hash = "${"0".repeat(64)}"\n`;
    const manifest = (hashOf: (archive: { name: string; sha256: string }) => string | undefined) => `manifest-version = "2"\ndate = "${verusRust.date}"\n\n${archives.flatMap(archive => hashOf(archive) === undefined ? [] : [table(archive, hashOf(archive)!)]).join("\n")}`;
    const own = (problems: string[]) => problems.filter(problem => archives.some(archive => problem.startsWith(`${archive.name}:`)));
    const good = manifest(archive => archive.sha256);
    assert.deepEqual(manifestHashes(good), new Map(archives.map(archive => [archive.url, archive.sha256])), "a package's xz archive and its hash are another key's");
    assert.deepEqual(own(rustPinProblems(good, "")), []);
    const other = "1".repeat(64);
    assert.deepEqual(own(rustPinProblems(manifest(archive => archive.name === "cargo (Windows)" ? other : archive.sha256), "")), [
        `cargo (Windows): the pin's SHA-256 is ${verusRustPin.windows.components[1]!.sha256}, and channel-rust-${verusRust.version}.toml lists ${other} for ${verusRustPin.windows.components[1]!.url}`,
    ]);
    assert.deepEqual(own(rustPinProblems(manifest(archive => archive.name === "rust-src" ? undefined : archive.sha256), "")), [`rust-src: channel-rust-${verusRust.version}.toml lists no ${verusRustSrcPin.url}`]);
    assert.match(rustPinProblems(good, `${other}  channel-rust-${verusRust.version}.toml\n`)[0]!, new RegExp(`^channel-rust-${verusRust.version.replaceAll(".", "\\.")}\\.toml's SHA-256 is [0-9a-f]{64}, and the release publishes ${other}$`));
});
