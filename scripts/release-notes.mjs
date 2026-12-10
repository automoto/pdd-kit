#!/usr/bin/env node
// The start of a GitHub Release's notes: the install commands for that version, each fetching the installer as the
// release's own tag holds it, so a release's commands stay the same however the installer changes later. GitHub puts
// the generated notes after them.
//
//   node scripts/release-notes.mjs <tag> <prerelease>   prints the Install section for <tag>, such as v0.2.0, where
//                                                       <prerelease> is true or false as release-version.mjs prints it

/** A release tag the installer takes: v, MAJOR.MINOR.PATCH, and a prerelease such as -rc.1. */
const releaseTag = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;

const [tag, prerelease] = process.argv.slice(2);
if (!releaseTag.test(tag ?? "") || (prerelease !== "true" && prerelease !== "false")) {
  console.error("Usage: node scripts/release-notes.mjs <tag> <prerelease>, such as v0.2.0 false or v0.2.0-rc.1 true.");
  process.exit(2);
}

const intro = prerelease === "true"
  ? `PDD Kit ${tag} is a prerelease. Once PDD Kit has a stable release, the installer takes the stable one unless you name this version, as these commands do.`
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
