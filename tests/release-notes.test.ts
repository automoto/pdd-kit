import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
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
  for (const path of ["scripts/release-notes.mjs", "scripts/build-release-notes.ts", "packages/core/src/release-rules.ts"]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(join(import.meta.dirname, "..", path), join(root, path));
  }
  return root;
}

const withoutChangelogs = checkout();

function preview(root: string, ...args: string[]) {
  const result = spawnProgramSync(thisNode, [join(root, "scripts/release-notes.mjs"), ...args], { cwd: root, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("without a changelog the tag's install commands are followed only by a link to its commits", () => {
  const { code, stdout, stderr } = preview(withoutChangelogs, "0.2.0-rc.1", "true");
  assert.equal(code, 0, stderr);
  assert.equal(stdout, `## Install

PDD Kit 0.2.0-rc.1 is a prerelease. The installer prefers a stable release unless you name this version, as these commands do. With the [GitHub CLI](https://cli.github.com) signed in, on macOS and Linux:

\`\`\`bash
gh api "repos/githubnext/pdd-kit/contents/scripts/install.sh?ref=0.2.0-rc.1" -H "Accept: application/vnd.github.raw" | bash -s -- --version 0.2.0-rc.1
\`\`\`

On Windows, with the GitHub CLI signed in, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((gh api "repos/githubnext/pdd-kit/contents/scripts/install.ps1?ref=0.2.0-rc.1" -H "Accept: application/vnd.github.raw" | Out-String))) -Version 0.2.0-rc.1
\`\`\`

When the repository is readable without a sign-in, you can download the installer directly instead. On macOS and Linux:

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/0.2.0-rc.1/scripts/install.sh | bash -s -- --version 0.2.0-rc.1
\`\`\`

On Windows, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/0.2.0-rc.1/scripts/install.ps1))) -Version 0.2.0-rc.1
\`\`\`

The installer checks the archive for your machine against this release's \`SHA256SUMS\`, and its build provenance when the GitHub CLI is signed in. To check an archive yourself, see [Check a release download](https://github.com/githubnext/pdd-kit/blob/main/docs/reference/verifying-your-install.md#check-a-release-download). For the installer's other options, see [Install](https://github.com/githubnext/pdd-kit#install).

## What's changed

[View commits through 0.2.0-rc.1](https://github.com/githubnext/pdd-kit/commits/0.2.0-rc.1/)`);
  assert.doesNotMatch(stdout, /\/main\/scripts\/|contents\/scripts\/install\.(sh|ps1) /, "no command fetches the installer from the default branch");
});

test("a linked changelog and a directory named CHANGELOG.md supply no release notes", { skip: needsLinks }, () => {
  const root = checkout();
  const target = join(temporary(), "other.md");
  writeFileSync(target, "## [0.0.1]\n\nAnother project's release.\n");
  symlinkSync(target, join(root, "CHANGELOG.md"), "file");
  mkdirSync(join(root, "packages/core/CHANGELOG.md"));
  assert.deepEqual(preview(root, "0.0.1", "false"), preview(withoutChangelogs, "0.0.1", "false"));
});

test("tells a stable release's readers to install it by its version", () => {
  const { code, stdout, stderr } = preview(withoutChangelogs, "0.0.1", "false");
  assert.equal(code, 0, stderr);
  assert.match(stdout, /^## Install\n\nTo install PDD Kit 0\.0\.1, run the installer with its version\. With the \[GitHub CLI\]\(https:\/\/cli\.github\.com\) signed in, on macOS and Linux:\n/);
  assert.equal(stdout.split("bash -s -- --version 0.0.1\n").length - 1, 2, "the gh and curl lines for macOS and Linux");
  assert.equal(stdout.split("install.ps1))) -Version 0.0.1\n").length - 1, 1, "the irm line for Windows");
  assert.equal(stdout.split("| Out-String))) -Version 0.0.1\n").length - 1, 1, "the gh line for Windows");
  assert.doesNotMatch(stdout, /prerelease/);
});

test("appends exactly the requested version's summary and complete entries after Install when available", () => {
  const root = checkout();
  writeFileSync(join(root, "CHANGELOG.md"), "## [Unreleased]\n\n## [0.0.1] - 2026-12-11\n\nThe first stable release.\n\n## [0.0.1-rc.1]\n\nCandidate.");
  writeFileSync(join(root, "packages/core/CHANGELOG.md"), "## [0.0.1]\n\n### Fixed\n\n- Fixed a check.\n");
  mkdirSync(join(root, "apps/skills"), { recursive: true });
  writeFileSync(join(root, "apps/skills/CHANGELOG.md"), "## [0.0.1]\n\n### Added\n\n- Added a skill.\n");
  const result = preview(root, "0.0.1", "false");
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /^## Install\n\nTo install PDD Kit 0\.0\.1,/);
  assert.equal(result.stdout.slice(result.stdout.indexOf("\n## What's changed")), `
## What's changed

The first stable release.

<details>
<summary>Full changelog</summary>

### Added

- Added a skill.

### Fixed

- Fixed a check.

</details>`);
  assert.equal(preview(root, "0.0.2", "false").stdout, preview(withoutChangelogs, "0.0.2", "false").stdout);
});

test("refuses a prefixed tag, the checkout's placeholder, and a prerelease flag that isn't true or false", () => {
  for (const args of [["v0.0.1", "false"], ["v0.1.0-alpha.3", "true"], ["0.0.0", "false"], ["0.0.1", "yes"], ["0.0.1"]]) {
    const { code, stdout, stderr } = preview(withoutChangelogs, ...args);
    assert.equal(code, 2, `${JSON.stringify(args)}: ${stdout}${stderr}`);
    assert.equal(stdout, "", JSON.stringify(args));
    assert.match(stderr, /such as 0\.0\.1 false or 0\.2\.0-rc\.1 true/);
  }
});
