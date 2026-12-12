import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { temporary } from "../packages/core/test/support/hermetic.ts";

const shim = join(import.meta.dirname, "support", "gh-release-shim.mjs");
const scratch = temporary("pdd-kit-gh-shim-");
after(() => rmSync(scratch, { recursive: true, force: true }));

const assets = join(scratch, "assets");
mkdirSync(assets);
for (const file of ["pdd-kit-0.2.0-linux-x64.tar.gz", "pdd-kit-0.2.0-win32-x64.zip", "SHA256SUMS"]) writeFileSync(join(assets, file), `${file} bytes`);

/** A stand-in for the real gh that writes its arguments to a file and exits 7, so a test sees whether the shim called it. */
const realGh = join(scratch, "real-gh");
const realGhCalls = join(scratch, "real-gh-calls");
writeFileSync(realGh, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${realGhCalls}"\nexit 7\n`);
chmodSync(realGh, 0o755);
const posixOnly = process.platform === "win32" ? "the stand-in real gh is a sh script" : false;

let runs = 0;
function gh(args: string[], env: Record<string, string> = {}) {
  rmSync(realGhCalls, { force: true });
  const into = join(scratch, `download-${runs++}`);
  const result = spawnSync(process.execPath, [shim, ...args.map(arg => arg.replace("{into}", into))], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", PDD_KIT_RELEASE_TEST_ASSETS: assets, PDD_KIT_RELEASE_TEST_TAG: "0.2.0", PDD_KIT_GH_REAL: realGh, ...env },
  });
  return { code: result.status, stderr: result.stderr, into, realGhCalls: existsSync(realGhCalls) ? readFileSync(realGhCalls, "utf8") : "" };
}

const download = (...patterns: string[]) => ["release", "download", "0.2.0", "-R", "githubnext/pdd-kit", ...patterns.flatMap(pattern => ["-p", pattern]), "-D", "{into}", "--clobber"];

describe("the release test's gh", () => {
  test("serves the requested files of the built release, and no others", () => {
    const { code, into, realGhCalls } = gh(download("pdd-kit-0.2.0-linux-x64.tar.gz", "SHA256SUMS"));
    assert.equal(code, 0);
    assert.deepEqual(readdirSync(into).sort(), ["SHA256SUMS", "pdd-kit-0.2.0-linux-x64.tar.gz"]);
    assert.equal(readFileSync(join(into, "SHA256SUMS"), "utf8"), "SHA256SUMS bytes");
    assert.equal(realGhCalls, "");
  });

  test("fails, as gh does, when a pattern matches no file", () => {
    const { code, stderr } = gh(download("pdd-kit-0.2.0-darwin-arm64.tar.gz", "SHA256SUMS"));
    assert.equal(code, 1);
    assert.match(stderr, /no assets match the file pattern pdd-kit-0\.2\.0-darwin-arm64\.tar\.gz/);
  });

  test("never substitutes a v-prefixed release for the bare tag", () => {
    const { code, stderr } = gh(["release", "download", "v0.2.0", "-p", "SHA256SUMS", "-D", "{into}"]);
    assert.equal(code, 1);
    assert.match(stderr, /release not found: v0\.2\.0/);
  });

  test("serves a published legacy tag exactly as named", () => {
    const { code, into } = gh(["release", "download", "v0.1.0-alpha.3", "-p", "SHA256SUMS", "-D", "{into}"], { PDD_KIT_RELEASE_TEST_TAG: "v0.1.0-alpha.3", PDD_KIT_RELEASE_TEST_PUBLISHED: "1" });
    assert.equal(code, 0);
    assert.equal(readFileSync(join(into, "SHA256SUMS"), "utf8"), "SHA256SUMS bytes");
  });

  test("off a tag, and only when asked, answers as a gh that can't check build provenance", () => {
    const { code, realGhCalls } = gh(["attestation", "verify", "--help"], { PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 1);
    assert.equal(realGhCalls, "", "the real gh isn't asked");
  });

  test("on a tag's run, passes attestation to the real gh even when asked not to", { skip: posixOnly }, () => {
    const { code, realGhCalls } = gh(["attestation", "verify", "pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit"], { PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "tag" });
    assert.equal(code, 7, "the real gh's exit code");
    assert.equal(realGhCalls, "attestation verify pdd-kit-0.2.0-linux-x64.tar.gz -R githubnext/pdd-kit\n");
  });

  test("a published release always uses the real gh to check provenance, even on a branch", { skip: posixOnly }, () => {
    const { code, realGhCalls } = gh(["attestation", "verify", "--help"], { PDD_KIT_RELEASE_TEST_PUBLISHED: "1", PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 7);
    assert.equal(realGhCalls, "attestation verify --help\n");
  });

  test("writes each attestation command it passes on, with the real gh's exit code, where a test can read it", { skip: posixOnly }, () => {
    const log = join(scratch, "attestation.log");
    gh(["attestation", "verify", "/tmp/x/pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit"], { GITHUB_REF_TYPE: "tag", PDD_KIT_GH_LOG: log });
    assert.deepEqual(JSON.parse(readFileSync(log, "utf8")), { args: ["attestation", "verify", "/tmp/x/pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit"], status: 7 });
  });

  test("passes attestation to the real gh when not asked to answer it", { skip: posixOnly }, () => {
    const { code, realGhCalls } = gh(["attestation", "verify", "--help"], { GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 7);
    assert.equal(realGhCalls, "attestation verify --help\n");
  });

  test("passes every other command to the real gh", { skip: posixOnly }, () => {
    const { code, realGhCalls } = gh(["auth", "status"]);
    assert.equal(code, 7);
    assert.equal(realGhCalls, "auth status\n");
  });
});
