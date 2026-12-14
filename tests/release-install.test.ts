import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { isReleaseTag } from "../packages/core/src/release-rules.ts";
import { shortSocketFolder } from "../packages/core/test/support/hermetic.ts";

// Installs the newest published release with this checkout's installers, the way a person does, and runs the command
// they install. It needs a signed-in gh and the network, so it runs only where PDD_KIT_RELEASE_TEST is set: in CI.
//
// The release workflow runs it before it publishes: PDD_KIT_RELEASE_TEST_ASSETS is the folder of the archives and
// SHA256SUMS it built, and PDD_KIT_RELEASE_TEST_TAG their tag. A gh first on PATH (tests/support/gh-release-shim.mjs)
// serves them to the installers as `gh release download` would, and passes every other command to the real gh.
// test.yml serves the newest published release the same way, with PDD_KIT_RELEASE_TEST_PUBLISHED=1: the folder then
// holds that release's files for this machine, which CI fetched once for its tag and keeps, so the installers download
// nothing through GitHub's API.
const repo = fileURLToPath(new URL("..", import.meta.url));
const windows = process.platform === "win32";

/**
 * The newest published release's tag, or undefined when gh answers that there is none, as in a repository not yet
 * released. Where these tests run, gh failing or answering with anything else is a failure, never a skip.
 */
function newest(): string | undefined {
  const listed = spawnSync("gh", ["release", "list", "-R", "githubnext/pdd-kit", "--exclude-drafts", "--limit", "100", "--json", "tagName", "--jq", '[.[].tagName | select(startswith("tools-") | not)][0] // empty'], { encoding: "utf8" });
  const found = (listed.stdout ?? "").replace(/\r?\n$/, "");
  if (listed.status === 0 && found === "") return undefined;
  if (listed.status !== 0 || !isReleaseTag(found.replace(/^v/, ""))) {
    throw new Error(`gh release list found no release tag (exit ${listed.status}): ${listed.stdout ?? ""}${listed.stderr ?? ""}${listed.error?.message ?? ""}`);
  }
  return found;
}
/** Only a published release can carry a legacy v. Keep its exact tag for downloads and attestation. */
function assetTag(): string {
  const named = process.env.PDD_KIT_RELEASE_TEST_TAG ?? "";
  if (!isReleaseTag(published ? named.replace(/^v/, "") : named)) throw new Error(`PDD_KIT_RELEASE_TEST_TAG names no release tag: "${named}"`);
  return named;
}
const assets = process.env.PDD_KIT_RELEASE_TEST_ASSETS;
/**
 * Whether PDD_KIT_RELEASE_TEST_ASSETS holds a published release's files rather than a build not yet published. In that
 * mode the folder and its tag must be given: the test never falls back to looking the release up, or skips.
 */
const published = process.env.PDD_KIT_RELEASE_TEST_PUBLISHED === "1";
if (process.env.PDD_KIT_RELEASE_TEST && published && !assets) throw new Error("PDD_KIT_RELEASE_TEST_PUBLISHED=1 names no folder of the release's files in PDD_KIT_RELEASE_TEST_ASSETS");
const tag = !process.env.PDD_KIT_RELEASE_TEST ? "" : assets ? assetTag() : newest() ?? "";
const skip = !process.env.PDD_KIT_RELEASE_TEST ? "installs a published release: set PDD_KIT_RELEASE_TEST, with gh signed in"
  : tag ? false : "githubnext/pdd-kit has no published release yet, so there is none to install";

// A short folder, as the runner's own temporary folder is: on Windows, an install's tools can refuse a path of more than 260 characters.
const scratch = realpathSync.native(shortSocketFolder());
after(() => rmSync(scratch, { recursive: true, force: true }));

/** The real gh, as this process finds it. */
function realGh(): string {
  const found = windows ? spawnSync("where.exe", ["gh"], { encoding: "utf8" }) : spawnSync("sh", ["-c", "command -v gh"], { encoding: "utf8" });
  const path = (found.stdout ?? "").split(/\r?\n/)[0]?.trim() ?? "";
  if (found.status !== 0 || !path) throw new Error("gh isn't on PATH");
  return path;
}

/** The environment's PATH variable, by the name it has here: Windows spells it Path. */
const pathKey = Object.keys(process.env).find(key => key.toUpperCase() === "PATH") ?? "PATH";

/**
 * With PDD_KIT_RELEASE_TEST_ASSETS, a folder with the gh stand-in as `gh` and `gh.cmd`, and the variables it reads; the
 * installers take gh only from an absolute PATH folder, which this one is.
 */
function ghStandIn(): Record<string, string> {
  if (!assets) return {};
  const folder = join(scratch, "gh");
  mkdirSync(folder, { recursive: true });
  const shim = join(repo, "tests", "support", "gh-release-shim.mjs");
  writeFileSync(join(folder, "gh"), `#!/bin/sh\nexec "${process.execPath}" "${shim}" "$@"\n`);
  chmodSync(join(folder, "gh"), 0o755);
  writeFileSync(join(folder, "gh.cmd"), `@"${process.execPath}" "${shim}" %*\r\n`);
  return { [pathKey]: `${folder}${delimiter}${process.env.PATH ?? ""}`, PDD_KIT_GH_REAL: realGh() };
}
const standIn = tag ? ghStandIn() : {};

/**
 * Whether an install from PDD_KIT_RELEASE_TEST_ASSETS must show it checked the release's build provenance with the real
 * gh: always for a published release, and for a built one but off a tag when the workflow asks the stand-in to answer as
 * a gh that can't, since nothing is attested there yet.
 */
const mustVerify = Boolean(assets) && (published || !(process.env.PDD_KIT_RELEASE_TEST_UNATTESTED === "1" && process.env.GITHUB_REF_TYPE !== "tag"));

let homes = 0;
/** A home folder of its own, and the environment that makes it the person's. */
function home() {
  // A home whose path has a space and letters outside ASCII, as many Windows profiles do.
  const folder = join(scratch, `home ${homes++} Ñ é`);
  const localAppData = join(folder, "AppData", "Local");
  mkdirSync(localAppData, { recursive: true });
  const ghLog = join(folder, "gh-attestation.log");
  return { folder, localAppData, ghLog, env: { ...process.env, ...standIn, PDD_KIT_GH_LOG: ghLog, HOME: folder, USERPROFILE: folder, LOCALAPPDATA: localAppData } };
}

/** Fails unless, where it must, the installer had the real gh verify the archive's build provenance, and gh did. */
function assertVerified(ghLog: string, output: string) {
  if (!mustVerify) return;
  assert.doesNotMatch(output, /build provenance wasn't checked/, "the installer fell back to the SHA-256 alone");
  const calls = existsSync(ghLog) ? readFileSync(ghLog, "utf8").trim().split("\n").map(line => JSON.parse(line) as { args: string[]; status: number }) : [];
  const identity = `https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/${tag}`;
  const verified = calls.some(({ args, status }) => status === 0 && args[0] === "attestation" && args[1] === "verify" && /pdd-kit-[^\\/]+\.(tar\.gz|zip)$/.test(args[2] ?? "")
    && args.some((arg, i) => arg === "--cert-identity" && args[i + 1] === identity));
  assert.ok(verified, `the real gh verified no archive's build provenance for ${identity}: ${JSON.stringify(calls)}`);
}

const version = tag.replace(/^v/, "");

/**
 * With a built release, fails unless the install in home `h` answers as that release afterwards: its pdd-kit
 * --version names it, and its pdd-kit mcp answers an ast_grep call through the native module it installed
 * (scripts/release-smoke.mjs).
 */
function assertInstalledRuns(h: ReturnType<typeof home>, output: string) {
  if (!assets || published) return;
  const smoke = spawnSync(process.execPath, [join(repo, "scripts", "release-smoke.mjs"), join(h.folder, ".pdd-kit", "app"), version], { env: h.env, encoding: "utf8" });
  assert.equal(smoke.status, 0, `${output}\n${smoke.stdout}${smoke.stderr}`);
}
const which = assets && !published ? `release ${tag}, built and not yet published,` : "the newest release";

/** The user's PATH as the registry holds it, `KIND|TEXT` with its %VARIABLES% unexpanded, or "" when it has none. */
const readUserPath = () =>
  spawnSync("powershell.exe", ["-NoProfile", "-Command", "$k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment'); if ($k -and $null -ne $k.GetValue('Path')) { [Console]::Out.Write($k.GetValueKind('Path').ToString() + '|' + $k.GetValue('Path', '', 'DoNotExpandEnvironmentNames')) }"], { encoding: "utf8" }).stdout;

/** Puts back the user's PATH that `readUserPath` read, its kind and text as they were. */
const writeUserPath = (kindAndText: string) => {
  const [kind, ...text] = kindAndText.split("|");
  spawnSync("powershell.exe", ["-NoProfile", "-Command", "$k = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment'); if ($env:PATH_KIND) { $k.SetValue('Path', $env:PATH_TEXT, $env:PATH_KIND) } else { $k.DeleteValue('Path', $false) }"], {
    env: { ...process.env, PATH_KIND: kind ?? "", PATH_TEXT: text.join("|") },
  });
};

if (windows && !skip) {
  const original = readUserPath();
  after(() => writeUserPath(original));
}

for (const shell of ["powershell.exe", "pwsh.exe"]) {
  for (const form of ["a file", "a script block"]) {
    test(`install.ps1, as ${form} in ${shell}, installs ${which} and its pdd-kit command runs`, { skip: !windows ? "install.ps1 runs on Windows" : skip }, () => {
      const h = home();
      let script = join(h.folder, "install.ps1");
      cpSync(join(repo, "scripts", "install.ps1"), script);
      const env = { ...h.env, PDD_KIT_INSTALLER: script, PDD_KIT_TAG: tag };
      if (form === "a script block") {
        // As a script, such as a CI step, runs the signed-in one-line install. The installer and the tag come in as data.
        script = join(h.folder, "install-as-block.ps1");
        writeFileSync(script, "& ([scriptblock]::Create((Get-Content -Raw -LiteralPath $env:PDD_KIT_INSTALLER))) -Version $env:PDD_KIT_TAG -Minimal\r\nexit $LASTEXITCODE\r\n");
      }
      const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, ...(form === "a file" ? ["-Version", tag, "-Minimal"] : [])];
      // From this checkout's folder: on GitHub's Windows runners it is on D:, and the home under the temporary folder is on
      // C:, as when a person runs the installer from a project on another drive.
      const installed = spawnSync(shell, args, { cwd: repo, env, encoding: "utf8", timeout: 600_000 });
      assert.equal(installed.status, 0, `${installed.stdout}${installed.stderr}`);
      assertVerified(h.ghLog, `${installed.stdout}${installed.stderr}`);
      const command = join(h.localAppData, "pdd-kit", "bin", "pdd-kit.cmd");
      // As a prompt runs it: cmd.exe, with the command's path quoted.
      const ran = spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `""${command}" --version"`], { env: h.env, encoding: "utf8", windowsVerbatimArguments: true });
      assert.equal(ran.stdout.trim(), `pdd-kit ${version}`, `${installed.stdout}${installed.stderr}\n${ran.stdout}${ran.stderr}`);
      assertInstalledRuns(h, `${installed.stdout}${installed.stderr}`);
    });
  }
}

test(`install.sh installs ${which} and its pdd-kit command runs`, { skip: windows ? "install.sh runs on macOS and Linux" : skip }, () => {
  const h = home();
  // From inside a git checkout that has nothing to do with PDD Kit, as when a person runs it in a project.
  const project = join(h.folder, "a project");
  mkdirSync(project);
  spawnSync("git", ["init", "--quiet", project]);
  const installed = spawnSync("bash", ["--norc", "--noprofile", "-s", "--", "--version", tag, "--minimal"], { cwd: project, env: h.env, input: readFileSync(join(repo, "scripts", "install.sh"), "utf8"), encoding: "utf8", timeout: 600_000 });
  assert.equal(installed.status, 0, `${installed.stdout}${installed.stderr}`);
  assertVerified(h.ghLog, `${installed.stdout}${installed.stderr}`);
  const ran = spawnSync(join(h.folder, ".local", "bin", "pdd-kit"), ["--version"], { env: h.env, encoding: "utf8" });
  assert.equal(ran.stdout.trim(), `pdd-kit ${version}`, `${installed.stdout}${installed.stderr}\n${ran.stdout}${ran.stderr}`);
  assertInstalledRuns(h, `${installed.stdout}${installed.stderr}`);
});
