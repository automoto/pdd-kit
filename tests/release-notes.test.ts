import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

// The release workflow publishes what this script writes as the start of each GitHub Release's notes.
const script = join(import.meta.dirname, "..", "scripts", "release-notes.mjs");

function notes(...args: string[]) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("writes the Install section for a version, each command fetching the installer as that version's tag holds it", () => {
  const { code, stdout, stderr } = notes("v0.1.0-alpha.3", "true");
  assert.equal(code, 0, stderr);
  assert.equal(stdout, `## Install

PDD Kit v0.1.0-alpha.3 is a prerelease. Once PDD Kit has a stable release, the installer takes the stable one unless you name this version, as these commands do. With the [GitHub CLI](https://cli.github.com) signed in, on macOS and Linux:

\`\`\`bash
gh api "repos/githubnext/pdd-kit/contents/scripts/install.sh?ref=v0.1.0-alpha.3" -H "Accept: application/vnd.github.raw" | bash -s -- --version v0.1.0-alpha.3
\`\`\`

On Windows, with the GitHub CLI signed in, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((gh api "repos/githubnext/pdd-kit/contents/scripts/install.ps1?ref=v0.1.0-alpha.3" -H "Accept: application/vnd.github.raw" | Out-String))) -Version v0.1.0-alpha.3
\`\`\`

When the repository is readable without a sign-in, you can download the installer directly instead. On macOS and Linux:

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/v0.1.0-alpha.3/scripts/install.sh | bash -s -- --version v0.1.0-alpha.3
\`\`\`

On Windows, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/v0.1.0-alpha.3/scripts/install.ps1))) -Version v0.1.0-alpha.3
\`\`\`

The installer checks the archive for your machine against this release's \`SHA256SUMS\`, and its build provenance when the GitHub CLI is signed in. To check an archive yourself, see [Check a release download](https://github.com/githubnext/pdd-kit/blob/main/docs/reference/verifying-your-install.md#check-a-release-download). For the installer's other options, see [Install](https://github.com/githubnext/pdd-kit#install).
`);
  assert.doesNotMatch(stdout, /\/main\/scripts\/|contents\/scripts\/install\.(sh|ps1) /, "no command fetches the installer from the default branch");
});

test("tells a stable release's readers to install it by its version", () => {
  const { code, stdout, stderr } = notes("v1.2.3", "false");
  assert.equal(code, 0, stderr);
  assert.match(stdout, /^## Install\n\nTo install PDD Kit v1\.2\.3, run the installer with its version\. With the \[GitHub CLI\]\(https:\/\/cli\.github\.com\) signed in, on macOS and Linux:\n/);
  assert.equal(stdout.split("bash -s -- --version v1.2.3\n").length - 1, 2, "the gh and curl lines for macOS and Linux");
  assert.equal(stdout.split("install.ps1))) -Version v1.2.3\n").length - 1, 1, "the irm line for Windows");
  assert.equal(stdout.split("| Out-String))) -Version v1.2.3\n").length - 1, 1, "the gh line for Windows");
  assert.doesNotMatch(stdout, /prerelease/);
});

test("refuses a tag that isn't v and a release version, and a prerelease flag that isn't true or false", () => {
  // Which tags are release tags is proved: isReleaseTag's contract in packages/core/src/release-rules.ts, and its
  // spots. This checks that the script refuses one, and the flag it reads itself.
  for (const args of [["0.1.0", "false"], ["v0.1.0", "yes"], ["v0.1.0"]]) {
    const { code, stdout, stderr } = notes(...args);
    assert.equal(code, 2, `${JSON.stringify(args)}: ${stdout}${stderr}`);
    assert.equal(stdout, "", JSON.stringify(args));
  }
});
