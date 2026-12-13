#!/usr/bin/env node
import { join } from "node:path";

import { isReleaseTag } from "../packages/core/src/release-rules.ts";
import { buildReleaseNotes, changelogDirectories, readChangelogFile } from "./build-release-notes.ts";

const [tag, prerelease] = process.argv.slice(2);
if (!isReleaseTag(tag ?? "") || (prerelease !== "true" && prerelease !== "false")) {
  console.error("Usage: node scripts/release-notes.mjs <tag> <prerelease>, such as 0.0.1 false or 0.2.0-rc.1 true.");
  process.exit(2);
}

const intro = prerelease === "true"
  ? `PDD Kit ${tag} is a prerelease. The installer prefers a stable release unless you name this version, as these commands do.`
  : `To install PDD Kit ${tag}, run the installer with its version.`;

process.stdout.write(`## Install

${intro} With the [GitHub CLI](https://cli.github.com) signed in, on macOS and Linux:

\`\`\`bash
gh api "repos/githubnext/pdd-kit/contents/scripts/install.sh?ref=${tag}" -H "Accept: application/vnd.github.raw" | bash -s -- --version ${tag}
\`\`\`

On Windows, with the GitHub CLI signed in, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((gh api "repos/githubnext/pdd-kit/contents/scripts/install.ps1?ref=${tag}" -H "Accept: application/vnd.github.raw" | Out-String))) -Version ${tag}
\`\`\`

When the repository is readable without a sign-in, you can download the installer directly instead. On macOS and Linux:

\`\`\`bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/${tag}/scripts/install.sh | bash -s -- --version ${tag}
\`\`\`

On Windows, in PowerShell:

\`\`\`powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/${tag}/scripts/install.ps1))) -Version ${tag}
\`\`\`

The installer checks the archive for your machine against this release's \`SHA256SUMS\`, and its build provenance when the GitHub CLI is signed in. To check an archive yourself, see [Check a release download](https://github.com/githubnext/pdd-kit/blob/main/docs/reference/verifying-your-install.md#check-a-release-download). For the installer's other options, see [Install](https://github.com/githubnext/pdd-kit#install).
`);

const root = join(import.meta.dirname, "..");
const changelogs = changelogDirectories(root).map(directory => readChangelogFile(join(root, directory, "CHANGELOG.md")) ?? "");
const changes = buildReleaseNotes(tag, changelogs) || `[View commits through ${tag}](https://github.com/githubnext/pdd-kit/commits/${tag}/)`;
process.stdout.write(`\n## What's changed\n\n${changes}`);
