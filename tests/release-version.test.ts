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

const release = (version: string, plugin: string, loaderVersion = version) => ({
  "package.json": manifest(version, `\n  "dependencies": { "@githubnext/pdd-kit-core": "${version}" },`),
  "packages/core/package.json": manifest(version, `\n  "type": "module",`),
  "apps/claude-code-plugin/.plugin-root/.claude-plugin/plugin.json": manifest(plugin),
  "apps/core-fixture/test/fixtures/package.json": manifest("9.9.9"),
  "packages/natives/Cargo.toml": `[package]\nname = "pdd-kit-natives"\nversion = "${version}"\n`,
  "packages/natives/Cargo.lock": `version = 4\n\n[[package]]\nname = "pdd-kit-natives"\nversion = "${version}"\n`,
  "packages/natives/index.js": loader(loaderVersion),
});

test("a plugin manifest in a hidden folder that is behind fails the check, and names the command that fixes it", () => {
  const { code, stderr } = run(repository(release("0.2.0", "0.1.0")));
  assert.equal(code, 1);
  assert.match(stderr, /apps\/claude-code-plugin\/\.plugin-root\/\.claude-plugin\/plugin\.json \(0\.1\.0\)/);
  assert.match(stderr, /Run: node scripts\/release-version\.mjs --set 0\.2\.0$/m);
});

test("a native loader whose version check names another version fails the check", () => {
  const { code, stderr } = run(repository(release("0.2.0", "0.2.0", "0.1.0")));
  assert.equal(code, 1);
  assert.match(stderr, /packages\/natives\/index\.js's version check \(0\.1\.0\)/);
  assert.doesNotMatch(stderr, /\\/, "every path is written with /, on Windows too");
});

test("a native loader whose version comparison isn't the one napi build writes fails the check, so --set can't miss it", () => {
  const root = repository({ ...release("0.2.0", "0.2.0"), "packages/natives/index.js": loader("0.2.0", "bindingPackageVersion") });
  const { code, stderr } = run(root);
  assert.equal(code, 1);
  assert.match(stderr, /packages\/natives\/index\.js's version check \(no version\)/);
});

test("--set changes only the version lines, everywhere, and the check then passes", () => {
  const root = repository(release("0.1.0", "0.1.0"));
  assert.equal(run(root, "--set", "0.2.0-rc.1").code, 0);
  assert.equal(readFileSync(join(root, "apps/claude-code-plugin/.plugin-root/.claude-plugin/plugin.json"), "utf8"), manifest("0.2.0-rc.1"));
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), manifest("0.2.0-rc.1", '\n  "dependencies": { "@githubnext/pdd-kit-core": "0.2.0-rc.1" },'));
  assert.match(readFileSync(join(root, "packages/natives/Cargo.lock"), "utf8"), /name = "pdd-kit-natives"\nversion = "0\.2\.0-rc\.1"/);
  assert.equal(readFileSync(join(root, "packages/natives/index.js"), "utf8"), loader("0.2.0-rc.1"));
  assert.equal(readFileSync(join(root, "apps/core-fixture/test/fixtures/package.json"), "utf8"), manifest("9.9.9"), "test fixtures keep their own versions");
  assert.deepEqual(run(root, "v0.2.0-rc.1"), { code: 0, stdout: "version=0.2.0-rc.1\nprerelease=true\n", stderr: "" });
});

test("a tag that isn't v and the version fails", () => {
  const { code, stderr } = run(repository(release("0.2.0", "0.2.0")), "v0.2.1");
  assert.equal(code, 1);
  assert.match(stderr, /The tag v0\.2\.1 doesn't match the root package\.json's version 0\.2\.0/);
});

test("--set refuses a version the installer wouldn't take as a release", () => {
  // Which versions are releases is proved: isReleaseVersion in packages/core/src/release-rules.ts, through
  // isReleaseTag's contract and its spots. This checks that the script refuses one and writes nothing.
  const root = repository(release("0.2.0", "0.2.0"));
  assert.equal(run(root, "--set", "0.2").code, 2);
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), release("0.2.0", "0.2.0")["package.json"]);
});
