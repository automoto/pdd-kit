# Releasing PDD Kit

This guide is for maintainers who publish a release: one archive per platform, SHA-256 checksums, and a provenance attestation per archive. The installer downloads the right archive, so nobody needs Rust. Release tags cannot be moved or deleted, and releases are immutable, so fix a bad release with a new version, such as `0.2.0-rc.2`.

## What a release contains

| Asset | Contents |
| --- | --- |
| `pdd-kit-VERSION-linux-x64.tar.gz` | The `pdd-kit/` folder with the native module for Linux x64 (glibc 2.17 or later) |
| `pdd-kit-VERSION-linux-arm64.tar.gz` | The same for Linux arm64 |
| `pdd-kit-VERSION-darwin-arm64.tar.gz` | The same for macOS on Apple silicon |
| `pdd-kit-VERSION-darwin-x64.tar.gz` | The same for macOS on Intel |
| `pdd-kit-VERSION-win32-x64.zip` | The same for Windows x64 |
| `SHA256SUMS` | One `HASH  FILE` line for each archive |

`pdd-kit/` holds the tagged commit's files minus tests, CI workflows and the native module's Rust and grammar sources. It adds `packages/natives/pdd-kit-natives.NAPI_PLATFORM.node`, where `NAPI_PLATFORM` is napi-rs's platform name, such as `linux-x64-gnu`. The workflow fails if the marketplace manifests (`.claude-plugin/`, `.factory-plugin/`, `.github/plugin/`, `.agents/plugins/`) or a compiled grammar's license is missing, or if a file mentions the release install test's stand-in for `gh`. `scripts/release-archive.mjs` lists what the archive holds, and `tests/release-archive.test.ts` checks the same files on every pull request. There is no `node_modules`: the installer runs `npm ci --omit=dev --ignore-scripts`. Linux on musl, such as Alpine, has no archive, so the installer builds the native module from a checkout.

## Publish a release

1. On a branch, set the version in every file that carries it, and merge the branch through a pull request:

   ```bash
   node scripts/release-version.mjs --set VERSION
   npm install --package-lock-only
   ```

   Replace `VERSION` with the version, such as `0.2.0`, or `0.2.0-rc.1` for a prerelease. The script sets the npm packages and their dependencies on each other, the native module's crate, platform packages and loader (`packages/natives/index.js`, which checks a platform package's version), and the plugins' manifests. `npm install` updates the lockfile.

1. Tag the merged commit and push the tag:

   ```bash
   git tag vVERSION
   git push origin vVERSION
   ```

1. Follow the `release` workflow run.

## What the release workflow does

| Job | What it does |
| --- | --- |
| `version` | Checks that every file the script sets carries the root `package.json` version, and that the tag is `v` and that version. Writes the notes' **Install** section (`scripts/release-notes.mjs`) as the `release-notes` artifact. |
| `build` | Builds the native module per platform (Linux with napi-rs's cross toolchain). Packs, unpacks and installs each archive, then checks that `pdd-kit --version` names the version and `pdd-kit mcp` answers an `ast_grep` call (`scripts/release-smoke.mjs`). Linux arm64 is checked in an arm64 container. |
| `checksums` | Writes `SHA256SUMS`. |
| `attest` | For a pushed tag, attests each archive's build provenance, with `attestations: write`. |
| `install-check` | Before publishing, installs the archives with the tagged commit's installers in a temporary home: `install.sh` on Linux and macOS, and `install.ps1` as a file and a script block in Windows PowerShell and PowerShell 7. Every install must run, pass and print the version; a skip fails. A `gh` stand-in first on `PATH` answers `gh release download` with the built archives, and sends other commands to the real `gh`. On a tag, each install needs `gh` to verify the run's attestation. |
| `release` | For a pushed tag, after every install passed, creates the GitHub Release. Only this job has `contents: write`. The notes are the **Install** section, then the generated notes. A `-` suffix makes a prerelease, never the latest release. |

## Test a release without publishing

These runs build, check and install, but publish nothing:

- A manual run on a branch (**Actions** > **release** > **Run workflow**).
- A pull request that changes `.github/workflows/release.yml`, `scripts/release-*.mjs`, `scripts/install.*`, `tests/release-install.test.ts`, the test's `gh` stand-in in `tests/support/`, `packages/natives/`, `packages/setup/` or `package-lock.json`.

The archives, `SHA256SUMS` and **Install** section are artifacts. Nothing is attested, so installs check only SHA-256. A manual run on a tag stops at once.

## Verify a downloaded archive

See [Check a release download](../reference/verifying-your-install.md#check-a-release-download).
