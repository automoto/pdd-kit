# Release PDD Kit

This guide is for maintainers who publish PDD Kit on [GitHub Releases](https://github.com/githubnext/pdd-kit/releases). Push a tag such as `0.0.1`, **without a leading `v`**, on the commit you want to release. The [release workflow](../../.github/workflows/release.yml) takes the version from the tag. It doesn't publish to a package registry.

Keep PDD Kit's version at `0.0.0` on `main`. Don't open a pull request to bump it. Only the release workflow sets the version in the build. For example, at tag `0.0.1`, `pdd-kit --version` prints `pdd-kit 0.0.0` if you installed from source and `pdd-kit 0.0.1` if you installed from a release archive.

## Prepare the changelogs

Before you tag a release, prepare its notes in a pull request. [Prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout) with Node.js 24.20 or later, including `npm run build:native` for collection. Run the commands from the repository root.

1. Run `npm run changelog:check` to validate the [fragments](../../CONTRIBUTING.md#fragment-format) without writing files.
1. Run `npm run changelog:collect`. It appends entries in filename order to the matching subsections of `## [Unreleased]` in each `CHANGELOG.md` and deletes the collected fragments. Review the entries and deletions together.
1. For a stable release, copy in all the entries from its prereleases, even if an app or package has no further changes. Include each change once under its original subsection. Never change a released section.
1. Insert a dated heading such as `## [0.0.1] - 2026-12-13` before the entries in the root changelog and in each app or package with changes. Use the exact tag and the UTC release date. Leave `## [Unreleased]` empty at the top.
1. Write a short summary in the [root changelog](../../CHANGELOG.md), between the version heading and the first subsection. Start with what users can do now. Group related changes across apps and packages in a few bullets, each with a bold lead and links to the relevant issues or pull requests. Credit external contributors with `[@USERNAME](https://github.com/USERNAME)`. Include a **Breaking change:** line with migration steps when needed. Don't repeat prerelease summaries.
1. Preview the notes for the exact version. For example, to preview the first stable version, run:

   ```bash
   node scripts/release-notes.mjs 0.0.1 false
   ```

   Replace `0.0.1` with the tag and `false` with `true` for a prerelease. Check the preview in order:

   - **What's Changed** shows the root summary. The preview keeps contributor profile links but drops the `@` from their labels. Put literal names such as `@scope/package` in backticks. If you see detailed entries or only a link, check the version heading and summary.
   - **Full Changelog** compares a stable release with the previous stable release, or a prerelease with the previous release of either kind. The script reads root changelog headings, newest first, so it works in a shallow checkout. If there's no earlier matching release, it links to the tag's commits instead.
   - Keep installation commands in the [README](../../README.md#install), not in the release notes.

1. Include the changelog edits and fragment deletions in the pull request. After it merges and CI passes, use that reviewed commit to publish the release.

## Publish a release

Use a fresh clone of `githubnext/pdd-kit` with that repository as `origin`. Remotes in the same clone share local tags. You need permission to push a release tag, Node.js 24.20 or later, and a Git signing key for this example.

Treat release tags and published assets as immutable. Run these commands in the same Bash session and stop if any command fails:

1. Check out the reviewed commit that passed CI and confirm it's on `main`:

   ```bash
   commit=MERGE_SHA
   git switch --detach "$commit" && git merge-base --is-ancestor HEAD origin/main
   ```

   Replace `MERGE_SHA` with the merge commit from the pull request. Don't assume it's still the tip of `main`. The ancestry check must exit `0`.

1. Check that the version is unused in `githubnext/pdd-kit`:

   ```bash
   version=0.0.1
   git ls-remote --tags origin "refs/tags/$version"
   ```

   Replace `0.0.1` with the version to publish. The command must succeed and print nothing. Use `MAJOR.MINOR.PATCH`, three numbers without leading zeros. For a prerelease, add a suffix such as `-rc.1`, with dots between groups of ASCII letters and digits. Don't use `0.0.0`, a `v` prefix, or `+` build metadata.

1. Check the tag and the `0.0.0` versions in the checkout without changing any files:

   ```bash
   node scripts/release-version.mjs "$version"
   ```

   For `0.0.1`, expect `version=0.0.1` and `prerelease=false`. For `0.0.2-rc.1`, expect `version=0.0.2-rc.1` and `prerelease=true`.

1. Create and push only that tag:

   ```bash
   git tag -s -m "PDD Kit $version" "$version" "$commit" &&
     git push origin "refs/tags/$version"
   ```

1. Follow the run under **Actions** > **release**. After it passes, confirm that the [Releases page](https://github.com/githubnext/pdd-kit/releases) lists eight archives, the provenance bundle, and `SHA256SUMS`. With the GitHub CLI, you can list the same assets:

   ```bash
   gh release view "$version" -R githubnext/pdd-kit \
     --json assets -q '.assets[].name'
   ```

## What a release contains

In these filenames, `VERSION` is the tag, for example `0.0.1`:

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

`pdd-kit/` holds the tagged commit's files with the release version, minus tests, CI workflows, PDD Kit's own proofs, and the native module's Rust and grammar sources. It adds `packages/natives/pdd-kit-natives.NAPI_PLATFORM.node`, where `NAPI_PLATFORM` is napi-rs's platform name, such as `linux-x64-gnu`. The workflow fails if a marketplace manifest (`.claude-plugin/`, `.factory-plugin/`, `.github/plugin/`, `.agents/plugins/`) or a compiled grammar's license is missing. It also fails if a file mentions the release install test's stand-in for `gh`. `scripts/release-archive.mjs` lists what the archive holds, and `tests/release-archive.test.ts` checks that list against the checkout. There is no `node_modules`: the installer runs `npm ci --omit=dev --ignore-scripts`.

A musl or Windows arm64 archive holds the same files, byte for byte, as its glibc or x64 sibling, but its own native module. The `checksums` job checks this with `node scripts/release-archive.mjs compare`. It also compares each file's permission bits, but as unpacked, not as the archive records them. The job unpacks each archive as the runner's user, and `tar -x` without `-p` clears the bits of that user's umask. So two archives whose recorded modes differ only in those bits compare alike.

</details>

## What the release workflow does

Only a tag push publishes a release, after every install passes. Each `build` job runs [`scripts/release-version.mjs`](../../scripts/release-version.mjs) with `--set` in its own checkout. The script updates PDD Kit's packages, their dependencies on each other, and the plugin manifests. It also updates the native module's crate, platform packages, and loader, plus the npm and Cargo lockfiles.

The job saves that tree before it builds the native module. It packs the saved tree, not `HEAD`, which still has `0.0.0`. The workflow doesn't commit these changes.

<details>
<summary>What each job does</summary>

| Job | What it does |
| --- | --- |
| `version` | Checks the `0.0.0` versions and the tag. Writes the [notes preview](#prepare-the-changelogs) (`scripts/release-notes.mjs`) as the `release-notes` artifact. |
| `build` | Sets the version before building the native module per platform: glibc Linux with napi-rs's cross toolchain, musl Linux with zig (pinned by version and SHA-256), and Windows arm64 on its own runner. Packs, unpacks and installs each archive, then checks that `pdd-kit --version` names the version and `pdd-kit mcp` answers an `ast_grep` call (`scripts/release-smoke.mjs`). Linux arm64 is checked in an arm64 container, and musl Linux in Alpine containers. |
| `checksums` | Writes `SHA256SUMS`, and checks that each musl and Windows arm64 archive holds what its glibc or x64 sibling holds, but its own native module. |
| `attest` | For a pushed tag, attests each archive's build provenance, with `attestations: write`. Adds the attestation's bundle, `pdd-kit-VERSION-provenance.sigstore.json`, to the release and lists it in `SHA256SUMS`. |
| `install-check` | Runs `tests/release-install.test.ts` with the commit's installers in a temporary home: `install.sh` on Linux and macOS, and in Alpine containers on x64 and arm64; and `install.ps1` on Windows x64 and arm64, as a file and a script block in Windows PowerShell and PowerShell 7. Every install must run, pass and print the version, and the installed `pdd-kit mcp` must answer an `ast_grep` call; a skip fails. The tests serve the built archives locally. On a tag, each install uses `gh` to verify the run's attestation. |
| `release` | Creates the GitHub Release. Only this job has `contents: write`. The job publishes the preview unchanged, with **What's Changed** and a link to the full comparison or commit history. It doesn't append pull request titles or author mentions. The job marks a stable release as **Latest** and a tag with a suffix such as `-rc.1` as a prerelease, never **Latest**. |

</details>

## Test a release without publishing

To test the release on a branch, select **Actions** > **release** > **Run workflow** and choose the branch. Pull requests that change the [workflow's listed paths](../../.github/workflows/release.yml), including the installers and release scripts, also run this check.

Both runs use `0.0.1` as a test version. They build and install the archives without creating a tag, attesting, or publishing. The installers check SHA-256 only. The run's artifacts include the archives, `SHA256SUMS`, and a preview of the release notes for that test version. A manual run on a tag fails.

## Fix a bad release

If a job failed for a short-lived reason, such as a network error, open the original tag push run and select **Re-run failed jobs**.

If the fix needs a code change, merge it into `main` and publish the next version, such as `0.0.2` after `0.0.1`. Don't move or delete a tag or replace a release.

## Verify a downloaded archive

See [Check a release download](../reference/verifying-your-install.md#check-a-release-download).
