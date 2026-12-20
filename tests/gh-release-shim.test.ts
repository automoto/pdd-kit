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
for (const file of ["pdd-kit-0.2.0-linux-x64.tar.gz", "pdd-kit-0.2.0-win32-x64.zip", "pdd-kit-0.1.0-alpha.3-provenance.sigstore.json", "SHA256SUMS"]) writeFileSync(join(assets, file), `${file} bytes`);

/** A stand-in for the real gh that writes its arguments to a file and exits 7, so a test sees whether the shim called it. */
const realGh = join(scratch, "real-gh");
const realGhCalls = join(scratch, "real-gh-calls");
writeFileSync(realGh, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${realGhCalls}"\nexit 7\n`);
chmodSync(realGh, 0o755);
const posixOnly = process.platform === "win32" ? "the stand-in real gh is a sh script" : false;

let runs = 0;
function runShim(args: string[], env: Record<string, string> = {}) {
  rmSync(realGhCalls, { force: true });
  const into = join(scratch, `download ${runs++} Ñ é`);
  mkdirSync(into);
  const result = spawnSync(process.execPath, [shim, ...args.map(arg => arg.replace("{into}", into))], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", PDD_KIT_RELEASE_TEST_ASSETS: assets, PDD_KIT_RELEASE_TEST_TAG: "0.2.0", PDD_KIT_GH_REAL: realGh, ...env },
  });
  return { code: result.status, stderr: result.stderr, into, realGhCalls: existsSync(realGhCalls) ? readFileSync(realGhCalls, "utf8") : "" };
}

const download = (tag: string, name: string) => ["curl", "-o", "{into}/file", `https://github.com/githubnext/pdd-kit/releases/download/${tag}/${name}`];

describe("the release test's downloads", () => {
  test("serves only the requested release file at curl's output path, without calling gh", () => {
    const { code, into, realGhCalls } = runShim(["curl", "-q", "-fsSL", "--retry", "3", "-o", "{into}/sums", "https://github.com/githubnext/pdd-kit/releases/download/0.2.0/SHA256SUMS"]);
    assert.equal(code, 0);
    assert.deepEqual(readdirSync(into), ["sums"]);
    assert.equal(readFileSync(join(into, "sums"), "utf8"), "SHA256SUMS bytes");
    assert.equal(realGhCalls, "");
  });

  test("fails locally when a release file is missing", () => {
    const { code, stderr, realGhCalls } = runShim(download("0.2.0", "pdd-kit-0.2.0-darwin-arm64.tar.gz"));
    assert.equal(code, 1);
    assert.match(stderr, /release file not found: pdd-kit-0\.2\.0-darwin-arm64\.tar\.gz/);
    assert.equal(realGhCalls, "");
  });

  test("never substitutes a v-prefixed release for the bare tag", () => {
    const { code, stderr } = runShim(download("v0.2.0", "SHA256SUMS"));
    assert.equal(code, 1);
    assert.match(stderr, /unexpected release URL: .*\/v0\.2\.0\/SHA256SUMS/);
  });

  test("serves a cached legacy release's bundle under its exact tag", () => {
    const { code, into } = runShim(download("v0.1.0-alpha.3", "pdd-kit-0.1.0-alpha.3-provenance.sigstore.json"), { PDD_KIT_RELEASE_TEST_TAG: "v0.1.0-alpha.3", PDD_KIT_RELEASE_TEST_PUBLISHED: "1" });
    assert.equal(code, 0);
    assert.equal(readFileSync(join(into, "file"), "utf8"), "pdd-kit-0.1.0-alpha.3-provenance.sigstore.json bytes");
  });
});

describe("the release test's gh", () => {
  test("off a tag, and only when asked, answers as a gh that can't check build provenance", () => {
    const { code, realGhCalls } = runShim(["attestation", "verify", "--help"], { PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 1);
    assert.equal(realGhCalls, "", "the real gh isn't asked");
  });

  test("on a tag's run, passes attestation to the real gh even when asked not to", { skip: posixOnly }, () => {
    const { code, realGhCalls } = runShim(["attestation", "verify", "pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit", "--bundle", "pdd-kit-0.2.0-provenance.sigstore.json"], { PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "tag" });
    assert.equal(code, 7, "the real gh's exit code");
    assert.equal(realGhCalls, "attestation verify pdd-kit-0.2.0-linux-x64.tar.gz -R githubnext/pdd-kit --bundle pdd-kit-0.2.0-provenance.sigstore.json\n");
  });

  test("a published release always uses the real gh to check provenance, even on a branch", { skip: posixOnly }, () => {
    const { code, realGhCalls } = runShim(["attestation", "verify", "--help"], { PDD_KIT_RELEASE_TEST_PUBLISHED: "1", PDD_KIT_RELEASE_TEST_UNATTESTED: "1", GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 7);
    assert.equal(realGhCalls, "attestation verify --help\n");
  });

  test("writes each attestation command it passes on, with the real gh's exit code, where a test can read it", { skip: posixOnly }, () => {
    const log = join(scratch, "attestation.log");
    runShim(["attestation", "verify", "/tmp/x/pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit", "--bundle", "/tmp/x/bundle"], { GITHUB_REF_TYPE: "tag", PDD_KIT_GH_LOG: log });
    assert.deepEqual(JSON.parse(readFileSync(log, "utf8")), { args: ["attestation", "verify", "/tmp/x/pdd-kit-0.2.0-linux-x64.tar.gz", "-R", "githubnext/pdd-kit", "--bundle", "/tmp/x/bundle"], status: 7 });
  });

  test("passes attestation to the real gh when not asked to answer it", { skip: posixOnly }, () => {
    const { code, realGhCalls } = runShim(["attestation", "verify", "--help"], { GITHUB_REF_TYPE: "branch" });
    assert.equal(code, 7);
    assert.equal(realGhCalls, "attestation verify --help\n");
  });

  test("never asks gh for credentials, release files or online attestations", () => {
    for (const args of [["auth", "status"], ["release", "download", "0.2.0"], ["attestation", "verify", "archive"]]) {
      const { code, stderr, realGhCalls } = runShim(args);
      assert.equal(code, 1);
      assert.match(stderr, /unexpected gh command/);
      assert.equal(realGhCalls, "");
    }
  });
});
