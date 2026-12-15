import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { temporary } from "../packages/core/test/support/hermetic.ts";

// install.sh with the real npm and the real pdd-kit command, on a copy of this checkout: the path a person takes.
const skip = process.platform === "win32" ? "install.sh runs on macOS and Linux" : false;

const repo = fileURLToPath(new URL("..", import.meta.url));
// The real path: npm reads a workspace checkout through a link, such as macOS's /var for /private/var, as out of step
// with its lockfile.
const scratch = realpathSync.native(temporary("pdd-kit-install-real-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A copy of the files git tracks here, without node_modules or anything else a build left behind. */
function copyCheckout(to: string) {
  const tracked = spawnSync("git", ["ls-files", "-z"], { cwd: repo, encoding: "utf8" }).stdout.split("\0").filter(Boolean);
  for (const file of tracked) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    cpSync(join(repo, file), join(to, file));
  }
}

test("a fresh checkout installs with the real npm, and the pdd-kit command it installs runs", { skip, timeout: 600_000 }, () => {
  const checkout = join(scratch, "pdd-kit");
  const home = join(scratch, "home");
  mkdirSync(home);
  copyCheckout(checkout);
  const env = {
    HOME: home,
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
    npm_config_cache: join(scratch, "npm-cache"),
    PDD_KIT_SKIP_NATIVE_BUILD: "1",
  };

  const install = spawnSync("bash", ["--norc", "--noprofile", join(checkout, "scripts", "install.sh"), "--verbose"], { env, encoding: "utf8" });
  assert.equal(install.status, 0, `${install.stdout}${install.stderr}`);
  assert.match(install.stdout, /^Agent +Result +Check$/m);
  assert.match(install.stdout, /^Claude Code +not found: no claude in an absolute PATH folder$/m);

  const version = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version as string;
  const command = join(home, ".local", "bin", "pdd-kit");
  const run = spawnSync(command, ["--version"], { env, encoding: "utf8" });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.match(run.stdout, new RegExp(version.replaceAll(".", "\\.")));
  assert.equal(spawnSync(command, ["help"], { env, encoding: "utf8" }).status, 0);
});
