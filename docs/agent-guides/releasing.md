# Releasing PDD Kit

This guide is for maintainers who publish a release: one archive per platform, SHA-256 checksums, and a provenance attestation per archive. The installer downloads the right archive, so nobody needs Rust. Release tags cannot be moved or deleted, and releases are immutable, so fix a bad release with a new version, such as `0.2.0-rc.2`.

## What a release contains

| Asset | Contents |
| --- | --- |
| `pdd-kit-VERSION-linux-x64.tar.gz` | The `pdd-kit/` folder with the native module for Linux x64 (glibc 2.17 or later) |
| `pdd-kit-VERSION-linux-arm64.tar.gz` | The same for Linux arm64 |
| `pdd-kit-VERSION-linux-x64-musl.tar.gz` | The same for Linux x64 with musl, such as Alpine Linux |
| `pdd-kit-VERSION-linux-arm64-musl.tar.gz` | The same for Linux arm64 with musl |
| `pdd-kit-VERSION-darwin-arm64.tar.gz` | The same for macOS on Apple silicon |
| `pdd-kit-VERSION-darwin-x64.tar.gz` | The same for macOS on Intel |
| `pdd-kit-VERSION-win32-x64.zip` | The same for Windows x64 |
| `pdd-kit-VERSION-win32-arm64.zip` | The same for Windows arm64 |
| `pdd-kit-VERSION-provenance.sigstore.json` | The Sigstore bundle of the archives' build provenance attestation. With it, `gh attestation verify --bundle` checks an archive without a sign-in. |
| `SHA256SUMS` | One `HASH  FILE` line for each archive, then one for the bundle |

<details>
<summary>What each archive holds, and what the workflow checks</summary>

`pdd-kit/` holds the tagged commit's files minus tests, CI workflows and the native module's Rust and grammar sources. It adds `packages/natives/pdd-kit-natives.NAPI_PLATFORM.node`, where `NAPI_PLATFORM` is napi-rs's platform name, such as `linux-x64-gnu`. The workflow fails if a marketplace manifest (`.claude-plugin/`, `.factory-plugin/`, `.github/plugin/`, `.agents/plugins/`) or a compiled grammar's license is missing. It also fails if a file mentions the release install test's stand-in for `gh`. `scripts/release-archive.mjs` lists what the archive holds, and `tests/release-archive.test.ts` checks the same files on every pull request. There is no `node_modules`: the installer runs `npm ci --omit=dev --ignore-scripts`.

A musl or Windows arm64 archive holds the same files, byte for byte, as its glibc or x64 sibling, but its own native module. The `checksums` job checks this with `node scripts/release-archive.mjs compare`. It also compares each file's permission bits, but as unpacked, not as the archive records them. The job unpacks each archive as the runner's user, and `tar -x` without `-p` clears the bits of that user's umask. So two archives whose recorded modes differ only in those bits compare alike.

</details>

## Publish a release

1. On a new branch from `main`, set the version in every file that carries it:

   ```bash
   git switch -c release/VERSION origin/main
   node scripts/release-version.mjs --set VERSION
   npm install --package-lock-only
   ```

   Replace `VERSION` with the version, such as `0.2.0`, or `0.2.0-rc.1` for a prerelease. The script sets the version of the npm packages, of their dependencies on each other, and of the plugins' manifests. It also sets it in the native module's crate, its platform packages, and its loader, `packages/natives/index.js`, which checks a platform package's version. `npm install` updates the lockfile.

1. Commit the change, push the branch, and merge it into `main` through a pull request, such as `chore(release): VERSION`.

1. Tag the version pull request's merge commit, and push the tag:

   ```bash
   git fetch origin
   git show MERGE_SHA:package.json | grep '"version"'   # must show VERSION
   git tag vVERSION MERGE_SHA
   git push origin vVERSION
   ```

   Replace `MERGE_SHA` with the merge commit that the pull request shows, or that `gh pr view NUMBER -R githubnext/pdd-kit --json mergeCommit -q .mergeCommit.oid` prints. Tag that commit, not the tip of `main`: another pull request can merge first, and a pushed tag cannot move.

1. Follow the run under **Actions** > **release**. When it passes, the release page, `https://github.com/githubnext/pdd-kit/releases/tag/vVERSION`, lists the eight archives, the provenance bundle and `SHA256SUMS`. `gh release view vVERSION -R githubnext/pdd-kit` shows the same.

## What the release workflow does

The `release` workflow runs six jobs: `version`, `build`, `checksums`, `attest`, `install-check` and `release`. Only `release` publishes: for a pushed tag, after every install passes.

<details>
<summary>What each job does</summary>

| Job | What it does |
| --- | --- |
| `version` | Checks that every file the script sets carries the root `package.json` version, and that the tag is `v` and that version. Writes the notes' **Install** section (`scripts/release-notes.mjs`) as the `release-notes` artifact. |
| `build` | Builds the native module per platform: glibc Linux with napi-rs's cross toolchain, musl Linux with zig (pinned by version and SHA-256), and Windows arm64 on its own runner. Packs, unpacks and installs each archive, then checks that `pdd-kit --version` names the version and `pdd-kit mcp` answers an `ast_grep` call (`scripts/release-smoke.mjs`). Linux arm64 is checked in an arm64 container, and musl Linux in Alpine containers. |
| `checksums` | Writes `SHA256SUMS`, and checks that each musl and Windows arm64 archive holds what its glibc or x64 sibling holds, but its own native module. |
| `attest` | For a pushed tag, attests each archive's build provenance, with `attestations: write`. Adds the attestation's bundle, `pdd-kit-VERSION-provenance.sigstore.json`, to the release and lists it in `SHA256SUMS`. |
| `install-check` | Before publishing, installs the archives with the tagged commit's installers in a temporary home: `install.sh` on Linux and macOS, and in Alpine containers on x64 and arm64; and `install.ps1` on Windows x64 and arm64, as a file and a script block in Windows PowerShell and PowerShell 7. Every install must run, pass and print the version, and the installed `pdd-kit mcp` must answer an `ast_grep` call; a skip fails. A `gh` stand-in first on `PATH` answers `gh release download` with the built archives, and sends other commands to the real `gh`. On a tag, each install needs `gh` to verify the run's attestation. |
| `release` | For a pushed tag, after every install passed, creates the GitHub Release. Only this job has `contents: write`. The notes are the **Install** section, then the generated notes. A `-` suffix makes a prerelease, never the latest release. |

</details>

## Test a release without publishing

These runs build, check and install, but publish nothing. They take the version from the branch's `package.json`, so you do not need to set one first:

- A manual run on a branch (**Actions** > **release** > **Run workflow**).
- A pull request that changes `.github/workflows/release.yml`, `scripts/release-*.mjs`, `scripts/install.*`, `tests/release-install.test.ts`, the test's `gh` stand-in in `tests/support/`, `packages/natives/`, `packages/setup/` or `package-lock.json`.

The archives, `SHA256SUMS` and **Install** section are artifacts. Nothing is attested, so installs check only SHA-256. A manual run on a tag stops at once.

## Fix a bad release

Release tags cannot be moved or deleted, and releases are immutable. So fix a bad release with a new version:

- **A bug in a published release:** fix it on `main`, then publish the next version, such as `0.2.1` after `0.2.0`, or `0.2.0-rc.2` after `0.2.0-rc.1`. Edit the bad release's notes to point to the fixed one.
- **A run that failed after the tag was pushed:** if a job failed for a short-lived reason, such as a network error, re-run it. Open the run and choose **Re-run failed jobs**. Otherwise, fix the cause on `main` and publish the next version. A manual run on the tag stops at once.

## Verify a downloaded archive

See [Check a release download](../reference/verifying-your-install.md#check-a-release-download).
