import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { shortSocketFolder } from "../packages/core/test/support/hermetic.ts";

// Installs PDD Kit from its source, as a contributor does from a checkout: a fresh worktree of this commit, installed in
// place by its own installer, which builds the native module that ast_grep uses. Then it checks the module loads. It
// needs the network, Rust and a C compiler, and takes minutes, so it runs only where PDD_KIT_SOURCE_TEST names the shell
// to run the installer in: sh, powershell or pwsh. The source-install workflow sets it.
const repo = fileURLToPath(new URL("..", import.meta.url));
const shell = process.env.PDD_KIT_SOURCE_TEST;

const skip = shell ? false : "installs from source: set PDD_KIT_SOURCE_TEST to sh, powershell or pwsh";

// A short folder: on Windows, the build of the native module this test installs fails on a path of more than 260 characters.
const scratch = realpathSync.native(shortSocketFolder());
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

test(`installs from source with ${shell ?? "the installer"}, with a native module that loads`, { skip }, t => {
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
  const app = join(home, "pdd-kit");
  const copied = spawnSync("git", ["-C", repo, "worktree", "add", "--detach", app, "HEAD"], { env, encoding: "utf8", timeout });
  assert.equal(copied.status, 0, `${copied.stdout}${copied.stderr}`);
  t.after(() => spawnSync("git", ["-C", repo, "worktree", "remove", "--force", app]));
  const installed = windows
    ? spawnSync(powershell, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(app, "scripts", "install.ps1"), "-Minimal"], { cwd: repo, env, encoding: "utf8", timeout })
    : spawnSync("bash", ["--norc", "--noprofile", join(app, "scripts", "install.sh"), "--minimal"], { cwd: home, env, encoding: "utf8", timeout });
  const said = `${installed.stdout}${installed.stderr}`;
  assert.equal(installed.status, 0, said);
  assert.match(said, /Installing PDD Kit from the checkout/, said);
  assert.doesNotMatch(said, /ast_grep is unavailable/, said);

  const args = ["--prefix", app, "run", "--loglevel=error", "ensure", "--workspace", "@githubnext/pdd-kit-natives"];
  // npm is a .cmd file on Windows, which runs only through cmd, with the path that has a space quoted.
  const ensure = windows
    ? spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `"npm ${args.map(arg => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" ")}"`], { cwd: app, env, encoding: "utf8", windowsVerbatimArguments: true })
    : spawnSync("npm", args, { cwd: app, env, encoding: "utf8" });
  assert.equal(ensure.status, 0, `${ensure.stdout}${ensure.stderr}`);
  assert.match(`${ensure.stdout}${ensure.stderr}`, /PDD Kit's native module loads\./);
});
