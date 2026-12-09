import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

// Installs PDD Kit from its source, building the native module that ast_grep uses, and checks the module loads. While
// there is no stable release, it runs this checkout's installer with no --version, which clones main, the way a person
// does. Once there is one, which that install takes instead, it installs a fresh clone of main from the clone itself, as
// on a machine no release is built for. It needs gh signed in,
// the network, Rust and a C compiler, and takes minutes, so it runs only where PDD_KIT_SOURCE_TEST names the shell to
// run the installer in: sh, powershell or pwsh. The source-install workflow sets it.
const repo = fileURLToPath(new URL("..", import.meta.url));
const shell = process.env.PDD_KIT_SOURCE_TEST;

/**
 * The tag of githubnext/pdd-kit's latest stable release, or "" when it has none. A stable release is what the installers
 * install by default; until there is one, they install from source. gh failing any other way fails the test.
 */
function stableRelease(): string {
  const latest = spawnSync("gh", ["api", "repos/githubnext/pdd-kit/releases/latest", "--jq", ".tag_name"], { encoding: "utf8" });
  if (latest.status === 0) return latest.stdout.trim();
  if (/HTTP 404|Not Found/.test(`${latest.stdout}${latest.stderr}`)) return "";
  throw new Error(`gh couldn't look up the latest release (exit ${latest.status}): ${latest.stdout}${latest.stderr}${latest.error?.message ?? ""}`);
}
const stable = shell ? stableRelease() : "";
const skip = shell ? false : "installs from source: set PDD_KIT_SOURCE_TEST to sh, powershell or pwsh";

const scratch = mkdtempSync(join(realpathSync.native(tmpdir()), "pdd-kit-source-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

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

// install.ps1 puts its command's folder on the user's PATH in the registry: the test puts the PATH back as it was.
if (process.platform === "win32" && !skip) {
  const original = readUserPath();
  after(() => writeUserPath(original));
}

test(`installs from source with ${shell ?? "the installer"}, with a native module that loads`, { skip }, () => {
  // A home whose path has a space and letters outside ASCII. Rust stays where the machine has it: rustup and cargo keep
  // their toolchains under the person's own home unless RUSTUP_HOME and CARGO_HOME say otherwise.
  const home = join(scratch, "home Ñ é");
  const localAppData = join(home, "AppData", "Local");
  mkdirSync(localAppData, { recursive: true });
  const env = {
    ...process.env,
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
    CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), ".cargo"),
    HOME: home,
    USERPROFILE: home,
    LOCALAPPDATA: localAppData,
  };
  const timeout = 40 * 60_000;
  const windows = process.platform === "win32";
  const powershell = shell === "pwsh" ? "pwsh.exe" : "powershell.exe";
  let installed;
  let app: string;
  if (!stable) {
    // No stable release: the one-line install, with no --version, clones main and builds it.
    app = join(home, ".pdd-kit", "app");
    if (windows) {
      const script = join(home, "install.ps1");
      cpSync(join(repo, "scripts", "install.ps1"), script);
      installed = spawnSync(powershell, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Minimal"], { cwd: repo, env, encoding: "utf8", timeout });
    } else {
      installed = spawnSync("bash", ["--norc", "--noprofile", "-s", "--", "--minimal"], { cwd: home, env, input: readFileSync(join(repo, "scripts", "install.sh"), "utf8"), encoding: "utf8", timeout });
    }
  } else {
    // A stable release: the one-line install takes it, so the same build from source runs another way, as on a machine
    // no release is built for: a fresh clone of main, installed in place by its own installer.
    console.log(`githubnext/pdd-kit has the stable release ${stable}, which the one-line install takes; installing a fresh clone of main from its checkout instead`);
    app = join(home, "pdd-kit");
    const cloned = spawnSync("gh", ["repo", "clone", "githubnext/pdd-kit", app, "--", "--quiet", "--depth", "1", "--branch", "main"], { env, encoding: "utf8", timeout });
    assert.equal(cloned.status, 0, `${cloned.stdout}${cloned.stderr}`);
    installed = windows
      ? spawnSync(powershell, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(app, "scripts", "install.ps1"), "-Minimal"], { cwd: repo, env, encoding: "utf8", timeout })
      : spawnSync("bash", ["--norc", "--noprofile", join(app, "scripts", "install.sh"), "--minimal"], { cwd: home, env, encoding: "utf8", timeout });
  }
  const said = `${installed.stdout}${installed.stderr}`;
  assert.equal(installed.status, 0, said);
  assert.match(said, stable ? /Installing PDD Kit from the checkout/ : /installing from its source/, said);
  assert.doesNotMatch(said, /ast_grep is unavailable/, said);

  const args = ["--prefix", app, "run", "--loglevel=error", "ensure", "--workspace", "@githubnext/pdd-kit-natives"];
  // npm is a .cmd file on Windows, which runs only through cmd, with the path that has a space quoted.
  const ensure = windows
    ? spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"npm ${args.map(arg => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" ")}"`], { cwd: app, env, encoding: "utf8", windowsVerbatimArguments: true })
    : spawnSync("npm", args, { cwd: app, env, encoding: "utf8" });
  assert.equal(ensure.status, 0, `${ensure.stdout}${ensure.stderr}`);
  assert.match(`${ensure.stdout}${ensure.stderr}`, /PDD Kit's native module loads\./);
});
