import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const script = join(import.meta.dirname, "..", "scripts", "release-version.mjs");
const rules = join(import.meta.dirname, "..", "packages", "core", "src", "release-rules.ts");
const printed = join(import.meta.dirname, "..", "packages", "core", "src", "workflows", "lib", "printed-path.ts");
const scratch = temporary("pdd-kit-release-version-");
after(() => rmSync(scratch, { recursive: true, force: true }));

let repos = 0;
/** A repository with `files`, tracked by git, and the script in its scripts/ folder, as the release workflow runs it. */
function repository(files: Record<string, string>): string {
  const root = join(scratch, `repo-${repos++}`);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  mkdirSync(join(root, "scripts"), { recursive: true });
  copyFileSync(script, join(root, "scripts", "release-version.mjs"));
  mkdirSync(join(root, "packages", "core", "src"), { recursive: true });
  copyFileSync(rules, join(root, "packages", "core", "src", "release-rules.ts"));
  mkdirSync(join(root, "packages", "core", "src", "workflows", "lib"), { recursive: true });
  copyFileSync(printed, join(root, "packages", "core", "src", "workflows", "lib", "printed-path.ts"));
  for (const args of [["init", "--quiet"], ["add", "--all"]]) assert.equal(spawnSync("git", args, { cwd: root }).status, 0);
  return root;
}

function run(root: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [join(root, "scripts", "release-version.mjs"), ...args], { cwd: root, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

const manifest = (version: string, extra = "") => `{\n  "name": "x",\n  "version": "${version}",${extra}\n  "keywords": ["a", "b"]\n}\n`;

/**
 * napi-rs's loader checks the platform package's version, as `napi build` writes it, twice per platform: with `compare`
 * as the version it compares, by default the package's version without its build metadata.
 */
const loader = (version: string, compare = "__napiStripBuildMetadata(bindingPackageVersion)") =>
  [1, 2].map(() => `        if (${compare} !== '${version}' && process.env.NAPI_RS_ENFORCE_VERSION_CHECK && process.env.NAPI_RS_ENFORCE_VERSION_CHECK !== '0') {\n          throw new Error(\`Native binding package version mismatch, expected ${version} but got \${bindingPackageVersion}. You can reinstall dependencies to fix this issue.\`)\n        }\n`).join("");

const lockfile = (version: string, dependency = version) => JSON.stringify({
  version,
  lockfileVersion: 3,
  packages: {
    "": { version, dependencies: { "@githubnext/pdd-kit-core": dependency } },
    "packages/core": { version, dependencies: { "@githubnext/pdd-kit-natives": version, external: "0.1.0" } },
    "packages/natives": { version },
    "node_modules/@githubnext/pdd-kit-natives": { resolved: "packages/natives", link: true },
    "node_modules/external": { version: "0.1.0", integrity: "sha512-unchanged" },
  },
}, null, 2) + "\n";

const release = (version: string, plugin: string, loaderVersion = version) => ({
  "package.json": manifest(version, `\n  "dependencies": { "@githubnext/pdd-kit-core": "${version}" },`),
  "package-lock.json": lockfile(version),
  "packages/natives/package.json": manifest(version),
  "packages/core/package.json": manifest(version, `\n  "type": "module",\n  "dependencies": { "@githubnext/pdd-kit-natives": "${version}", "external": "0.1.0" },`),
  "apps/claude-code-plugin/.plugin-root/.claude-plugin/plugin.json": manifest(plugin),
  "apps/core-fixture/test/fixtures/package.json": manifest("9.9.9"),
  "packages/natives/Cargo.toml": `[package]\nname = "pdd-kit-natives"\nversion = "${version}"\n`,
  "packages/natives/Cargo.lock": `version = 4\n\n[[package]]\nname = "pdd-kit-natives"\nversion = "${version}"\n`,
  "packages/natives/index.js": loader(loaderVersion),
});

test("the checkout carries the 0.0.0 placeholder everywhere", () => {
  const { code, stderr } = run(join(import.meta.dirname, ".."));
  assert.equal(code, 0, stderr);
});

test("a plugin manifest in a hidden folder that is behind fails the check, and names the command that fixes it", () => {
  const { code, stderr } = run(repository(release("0.0.0", "0.1.0")));
  assert.equal(code, 1);
  assert.match(stderr, /apps\/claude-code-plugin\/\.plugin-root\/\.claude-plugin\/plugin\.json \(0\.1\.0\)/);
  assert.match(stderr, /Run: node scripts\/release-version\.mjs --set 0\.0\.0$/m);
});

test("a compact dependency on another workspace is checked and stamped like any other", () => {
  const compact = (version: string) => manifest("0.0.0", `\n  "dependencies": {"@githubnext/pdd-kit-core":"${version}"},`);
  const root = repository({ ...release("0.0.0", "0.0.0"), "package.json": compact("0.1.0") });
  assert.match(run(root).stderr, /package\.json's @githubnext\/pdd-kit-core \(0\.1\.0\)/);
  assert.equal(run(root, "--set", "0.0.0").code, 0);
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), compact("0.0.0"));
});

test("a stale workspace dependency in the npm lockfile fails the check before stamping", () => {
  const root = repository({ ...release("0.0.0", "0.0.0"), "package-lock.json": lockfile("0.0.0", "0.1.0") });
  const { code, stderr } = run(root);
  assert.equal(code, 1);
  assert.match(stderr, /package-lock\.json.*@githubnext\/pdd-kit-core \(0\.1\.0\)/);
});

test("the lockfile cannot omit a dependency on another workspace, even when npm ci accepts it", () => {
  const lock = JSON.parse(lockfile("0.0.0"));
  delete lock.packages[""].dependencies;
  const root = repository({ ...release("0.0.0", "0.0.0"), "package-lock.json": JSON.stringify(lock) });
  const { code, stderr } = run(root);
  assert.equal(code, 1);
  assert.match(stderr, /package-lock\.json.*@githubnext\/pdd-kit-core/);
});

test("a native loader whose version check names another version fails the check", () => {
  const { code, stderr } = run(repository(release("0.0.0", "0.0.0", "0.1.0")));
  assert.equal(code, 1);
  assert.match(stderr, /packages\/natives\/index\.js's version check \(0\.1\.0\)/);
  assert.doesNotMatch(stderr, /\\/, "every path is written with /, on Windows too");
});

test("a native loader whose version comparison isn't the one napi build writes fails the check, so --set can't miss it", () => {
  const root = repository({ ...release("0.0.0", "0.0.0"), "packages/natives/index.js": loader("0.0.0", "bindingPackageVersion") });
  const { code, stderr } = run(root);
  assert.equal(code, 1);
  assert.match(stderr, /packages\/natives\/index\.js's version check \(no version\)/);
});

test("--set changes only the version lines everywhere, and restores the checkout to 0.0.0", () => {
  const root = repository(release("0.1.0", "0.1.0"));
  assert.equal(run(root, "--set", "0.2.0-rc.1").code, 0);
  assert.equal(readFileSync(join(root, "apps/claude-code-plugin/.plugin-root/.claude-plugin/plugin.json"), "utf8"), manifest("0.2.0-rc.1"));
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), manifest("0.2.0-rc.1", '\n  "dependencies": { "@githubnext/pdd-kit-core": "0.2.0-rc.1" },'));
  assert.equal(readFileSync(join(root, "package-lock.json"), "utf8"), lockfile("0.2.0-rc.1"), "only workspace versions and dependencies change; registry packages and links are untouched");
  assert.match(readFileSync(join(root, "packages/natives/Cargo.lock"), "utf8"), /name = "pdd-kit-natives"\nversion = "0\.2\.0-rc\.1"/);
  assert.equal(readFileSync(join(root, "packages/natives/index.js"), "utf8"), loader("0.2.0-rc.1"));
  assert.equal(readFileSync(join(root, "apps/core-fixture/test/fixtures/package.json"), "utf8"), manifest("9.9.9"), "test fixtures keep their own versions");
  assert.equal(run(root, "--set", "0.0.0").code, 0);
  assert.equal(run(root).code, 0);
});

test("the checkout must use 0.0.0 even if all files agree on a release version", () => {
  const { code, stderr } = run(repository(release("0.0.1", "0.0.1")));
  assert.equal(code, 1);
  assert.match(stderr, /package\.json \(0\.0\.1\)/);
  assert.match(stderr, /--set 0\.0\.0/);
});

test("the release job reads a bare tag without changing the checkout", () => {
  const root = repository(release("0.0.0", "0.0.0"));
  assert.deepEqual(run(root, "0.0.1"), { code: 0, stdout: "version=0.0.1\nprerelease=false\n", stderr: "" });
  assert.deepEqual(run(root, "0.2.0-rc.1"), { code: 0, stdout: "version=0.2.0-rc.1\nprerelease=true\n", stderr: "" });
  assert.equal(run(root).code, 0, "all files still carry the checkout version");
});

test("a placeholder, prefixed or malformed tag supplies no release job outputs", () => {
  const root = repository(release("0.0.0", "0.0.0"));
  for (const tag of ["0.0.0", "v0.1.0-alpha.3", "0.0.1-rc..1", "0.0.1\nprerelease=true"]) {
    const { code, stdout, stderr } = run(root, tag);
    assert.equal(code, 1, tag);
    assert.equal(stdout, "");
    assert.match(stderr, /bare release tag/);
  }
});

test("--set refuses a version the installer wouldn't take as a release", () => {
  // Which versions are releases is proved: isReleaseVersion in packages/core/src/release-rules.ts, through
  // isReleaseTag's contract and its spots. This checks that the script refuses one and writes nothing.
  const root = repository(release("0.2.0", "0.2.0"));
  assert.equal(run(root, "--set", "0.2").code, 2);
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), release("0.2.0", "0.2.0")["package.json"]);
});
