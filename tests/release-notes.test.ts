import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { spawnProgramSync, thisNode } from "../packages/core/src/program-launch.ts";

// The release workflow publishes what this script writes as the start of each GitHub Release's notes.
const script = join(import.meta.dirname, "..", "scripts", "release-notes.mjs");

function notes(...args: string[]) {
  const result = spawnProgramSync(thisNode, [script, ...args], { encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("writes the Install section for a version, each command fetching the installer as that version's tag holds it", () => {
  const { code, stdout, stderr } = notes("0.2.0-rc.1", "true");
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
`);
  assert.doesNotMatch(stdout, /\/main\/scripts\/|contents\/scripts\/install\.(sh|ps1) /, "no command fetches the installer from the default branch");
});

test("tells a stable release's readers to install it by its version", () => {
  const { code, stdout, stderr } = notes("0.0.1", "false");
  assert.equal(code, 0, stderr);
  assert.match(stdout, /^## Install\n\nTo install PDD Kit 0\.0\.1, run the installer with its version\. With the \[GitHub CLI\]\(https:\/\/cli\.github\.com\) signed in, on macOS and Linux:\n/);
  assert.equal(stdout.split("bash -s -- --version 0.0.1\n").length - 1, 2, "the gh and curl lines for macOS and Linux");
  assert.equal(stdout.split("install.ps1))) -Version 0.0.1\n").length - 1, 1, "the irm line for Windows");
  assert.equal(stdout.split("| Out-String))) -Version 0.0.1\n").length - 1, 1, "the gh line for Windows");
  assert.doesNotMatch(stdout, /prerelease/);
});

test("refuses a prefixed tag, the checkout's placeholder, and a prerelease flag that isn't true or false", () => {
  for (const args of [["v0.0.1", "false"], ["v0.1.0-alpha.3", "true"], ["0.0.0", "false"], ["0.0.1", "yes"], ["0.0.1"]]) {
    const { code, stdout, stderr } = notes(...args);
    assert.equal(code, 2, `${JSON.stringify(args)}: ${stdout}${stderr}`);
    assert.equal(stdout, "", JSON.stringify(args));
    assert.match(stderr, /such as 0\.0\.1 false or 0\.2\.0-rc\.1 true/);
  }
});
