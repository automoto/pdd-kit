import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { load } from "js-yaml";

import { spawnProgramSync, thisNode } from "../packages/core/src/program-launch.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { needsLinks } from "../packages/core/test/support/links.ts";

test("the release job publishes the reviewed notes file without appending GitHub's PR titles or mentions", () => {
  const workflow = load(readFileSync(join(import.meta.dirname, "../.github/workflows/release.yml"), "utf8")) as {
    jobs: { release: { steps: { run?: string }[] } };
  };
  const publish = workflow.jobs.release.steps.find(step => step.run?.includes("gh release create"))?.run;
  assert.ok(publish);
  assert.match(publish, /--notes-file notes\/release-notes\.md/);
  assert.doesNotMatch(publish, /--generate-notes\b/);
});

function checkout() {
  const root = temporary();
  mkdirSync(join(root, "scripts"));
  for (const path of ["scripts/release-notes.mjs", "scripts/build-release-notes.ts"]) {
    copyFileSync(join(import.meta.dirname, "..", path), join(root, path));
  }
  mkdirSync(join(root, "packages/core"), { recursive: true });
  symlinkSync(join(import.meta.dirname, "../packages/core/src"), join(root, "packages/core/src"), process.platform === "win32" ? "junction" : "dir");
  return root;
}

const withoutChangelogs = checkout();

function preview(root: string, ...args: string[]) {
  const result = spawnProgramSync(thisNode, [join(root, "scripts/release-notes.mjs"), ...args], { cwd: root, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("without a changelog the release links to commits, with no installation instructions", () => {
  const { code, stdout, stderr } = preview(withoutChangelogs, "0.2.0-rc.1", "true");
  assert.equal(code, 0, stderr);
  assert.equal(stdout.trimEnd(), `## What's Changed

[View commits through 0.2.0-rc.1](https://github.com/githubnext/pdd-kit/commits/0.2.0-rc.1/)`);
});

test("a linked changelog and a directory named CHANGELOG.md supply no release notes", { skip: needsLinks }, () => {
  const root = checkout();
  const target = join(temporary(), "other.md");
  writeFileSync(target, "## [0.0.1]\n\nAnother project's release.\n");
  symlinkSync(target, join(root, "CHANGELOG.md"), "file");
  mkdirSync(join(root, "packages/core/CHANGELOG.md"));
  assert.deepEqual(preview(root, "0.0.1", "false"), preview(withoutChangelogs, "0.0.1", "false"));
});

test("the first stable release links to commits through its tag, not the release candidate", () => {
  const root = checkout();
  writeFileSync(join(root, "CHANGELOG.md"), "## [0.0.1]\n\nThe first stable release.\n\n## [0.0.1-rc.1]\n\nCandidate.");
  const { code, stdout, stderr } = preview(root, "0.0.1", "false");
  assert.equal(code, 0, stderr);
  assert.equal(stdout.trimEnd(), `## What's Changed

The first stable release.

[View commits through 0.0.1](https://github.com/githubnext/pdd-kit/commits/0.0.1/)`);
  assert.doesNotMatch(stdout, /## Install|curl|\birm\b|install\.(sh|ps1)|prerelease/i);
});

test("without Git history, a stable release shows only the summary and compares against the previous stable release", () => {
  const root = checkout();
  writeFileSync(join(root, "CHANGELOG.md"), `## [Unreleased]

## [0.0.11]

A later version.

## [0.0.10] - 2026-12-11

- **Faster checks.** Reuse the cache. ([#1](https://github.com/githubnext/pdd-kit/pull/1) by [@alex](https://github.com/alex))

## [0.0.10-rc.1]

Candidate.

## [0.0.9] - 2026-12-10

An earlier version.
`.replaceAll("\n", "\r\n"));
  writeFileSync(join(root, "packages/core/CHANGELOG.md"), "## [0.0.10]\n\n### Fixed\n\n- Fixed a check.\n");
  const { code, stdout, stderr } = preview(root, "0.0.10", "false");
  assert.equal(code, 0, stderr);
  assert.equal(stdout.trimEnd(), `## What's Changed

- **Faster checks.** Reuse the cache. ([#1](https://github.com/githubnext/pdd-kit/pull/1) by [alex](https://github.com/alex))

**Full Changelog**: https://github.com/githubnext/pdd-kit/compare/0.0.9...0.0.10`);
});

test("a prerelease preview without a summary compares to the previous candidate and lists each change once", () => {
  const root = checkout();
  writeFileSync(join(root, "CHANGELOG.md"), "## [Unreleased]\n\n## [0.2.0-rc.9]\n\nEarlier candidate.\n\n## [0.1.0]\n");
  const change = "## [0.2.0-rc.10]\n\n### Fixed\n\n- Fixed a check.\n";
  writeFileSync(join(root, "packages/core/CHANGELOG.md"), change);
  mkdirSync(join(root, "apps/skills"), { recursive: true });
  writeFileSync(join(root, "apps/skills/CHANGELOG.md"), change);
  const { code, stdout, stderr } = preview(root, "0.2.0-rc.10", "true");
  assert.equal(code, 0, stderr);
  assert.equal(stdout.trimEnd(), `## What's Changed

### Fixed

- Fixed a check.

**Full Changelog**: https://github.com/githubnext/pdd-kit/compare/0.2.0-rc.9...0.2.0-rc.10`);
});

test("refuses invalid tags and missing, invalid or contradictory prerelease flags", () => {
  for (const args of [
    ["v0.0.1", "false"], ["v0.1.0-alpha.3", "true"], ["0.0.0", "false"], ["0.0.1", "yes"], ["0.0.1"],
    ["0.0.1", "true"], ["0.2.0-rc.1", "false"],
  ]) {
    const { code, stdout, stderr } = preview(withoutChangelogs, ...args);
    assert.equal(code, 2, `${JSON.stringify(args)}: ${stdout}${stderr}`);
    assert.equal(stdout, "", JSON.stringify(args));
    assert.match(stderr, /such as 0\.0\.1 false or 0\.2\.0-rc\.1 true/);
  }
});
