# Installing and removing PDD Kit

This guide is for maintainers who change the installers ([`scripts/install.sh`](../../scripts/install.sh), [`scripts/install.ps1`](../../scripts/install.ps1), [`scripts/install.cmd`](../../scripts/install.cmd)), `pdd-kit setup` or `pdd-kit uninstall` ([`packages/setup/`](../../packages/setup/)). They follow one rule: remove only what PDD Kit provably made. When in doubt, keep the file or folder and name it.

Setup's steps for each agent are in [`packages/setup/src/agents.ts`](../../packages/setup/src/agents.ts), one entry per agent: Atomic, Pi, Claude Code, Codex, Copilot CLI, Droid, Gemini CLI, Kiro CLI, OpenCode and Amp. Each entry runs the agent's own commands to install and remove its integration.

## Installer output

The installers run `pdd-kit setup` with `PDD_KIT_INSTALL=1` for the short summary or `PDD_KIT_INSTALL=verbose` for `--verbose` (`-Verbose` on Windows). Set it only for that command. Older releases ignore the variable but reject new setup options.

Show warnings and `PATH` advice before setup. Setup knows the installed version and which agents it configured, so it prints the summary and the first prompt. With `--minimal`, the installer skips setup and tells the user to run `pdd-kit setup` later. With `--dry-run`, show the planned changes instead of reporting success.

## Release tags and filenames

Resolve the public `releases/latest` redirect before trying the public REST API. Use the release list only for `--prerelease` or when the API confirms there's no stable release. Keep the exact GitHub release tag in download URLs and the `--cert-identity` value for `gh attestation verify`. For example, tag `0.0.1` uses `@refs/tags/0.0.1` in the identity and `pdd-kit-0.0.1-linux-x64.tar.gz` for the Linux x64 archive. When parsing a legacy tag, omit its leading `v` only from the asset filename.

The installer must not add a `v` to a tag or try a different tag when a download fails. `0.0.0` is the checkout version, not a release. See [Choose options](../getting-started/installation.md#choose-options) and [Check a release download](../reference/verifying-your-install.md#check-a-release-download).

## What PDD Kit owns, and how it knows

| What | Where | Mark |
| --- | --- | --- |
| The installer's copy | `~/.pdd-kit/app` | `~/.pdd-kit/app/.pdd-kit-installer`, the record of each file with its SHA-256 and each link with its target, under an ID that is new for each install. `packages/setup/src/installed-copy.ts` writes it only into a folder the installer just made. |
| The `pdd-kit` command | `~/.local/bin/pdd-kit`; on Windows, `%LOCALAPPDATA%\pdd-kit\bin\pdd-kit.cmd` and `pdd-kit.mjs` | A marking line in the file |
| The command's `PATH` entry (Windows) | The user's `PATH` in the registry | `%LOCALAPPDATA%\pdd-kit\added-to-path`, written when the installer adds it |
| Setup's record | `~/.pdd-kit/setup.json` | Its path |
| A proof toolchain | `~/.pdd-kit/tools/<tool>/<version>` | `.pdd-kit-tool.json` |
| An agent's integration | The agent's settings | The agent's own record, read with its commands (`packages/setup/src/agents.ts`) |

An install writes `.pdd-kit-tool.json` when it finishes in a folder it made, or repairs a folder that had the mark. The mark is one line, `{"tool":…,"version":…,"id":…}`, with an ID of that install. A mark that differs by one byte, such as the same record indented, is not PDD Kit's. PDD Kit installs and marks a tool only when its name and version are printable ASCII without `"` or `\`, as every pinned tool's are. `tool-mark.ts` proves the mark check for those names, and a folder of any other name is never PDD Kit's.

## What an update and uninstall do

- **An update** moves the new copy into place from a new folder next to the installed one. From the old copy it removes only recorded files that still hold what the installer put there. Anything else stays in `~/.pdd-kit/app.old-…/app`, and the installer names it.
- **`pdd-kit update`** (`packages/core/src/update.ts`) stops before lookup for a source checkout (version `0.0.0` or no `.pdd-kit-installer`) or with `PDD_KIT_OFFLINE=1`. Run the installed copy's installer only for a newer stable release. Pass the exact tag, including a legacy `v`, with `--version` (`-Version` on Windows). The installer checks SHA-256 and, when possible, build provenance. It warns when it can't check provenance and stops if a check fails.
  - Run `install.sh` on bash's stdin or `install.ps1` as a PowerShell script block. Run as a file in the installed copy, either would treat it as a checkout. Pass the path, tag and agent list to PowerShell through the environment, never as command text.
  - `pdd-kit setup --agents` records the selected IDs in `agents` in `~/.pdd-kit/setup.json`. Pass them back with `--agents` (`-Agents` on Windows). Setup without `--agents` removes that field but writes the record, even if it's just `{}`. Only a missing record means skip setup (`--minimal` or `-Minimal`). An unreadable or malformed record or an unknown agent stops the update before installation.
  - Both installers replace the app before writing the command and running setup. A nonzero exit doesn't tell you which version is installed. Advise `pdd-kit --version` and, if setup failed, `pdd-kit setup` with the original selection.
- **A copy an earlier installer cloned and built** carries the clone's mark, `.git/pdd-kit-installer`, or the record. The installers still own it, and an update replaces it with a release. They no longer build from source: on a machine no release is built for, they stop and point at `CONTRIBUTING.md`.
- **`pdd-kit uninstall`** removes each agent's integration, the command, its `PATH` entry, and the installer's copy as an update removes the old one.
  - `--purge` also removes setup's record, and each marked folder in `~/.pdd-kit/tools`, whole, with anything a person put inside it.
  - It lists what it removes, with sizes, and what it keeps, before it asks. When done, it names what it kept.

## What this protects

- A person's files in PDD Kit's folders, and recorded files they changed.
- Git work: a `.git` in the copy is never recorded or removed.
- Earlier folders: a toolchain folder that existed before its install is never marked.
- Earlier links: the installers refuse a `~/.pdd-kit` or `~/.pdd-kit/app` that is a link or junction, and uninstall removes nothing through one.
- Changes while uninstall asks: before each removal, it checks the folder (by device and inode), record or mark, and content again. It keeps anything that changed or sits behind a link. It also keeps Kiro CLI's power and Amp's pldb server when it cannot first save setup's record, which must stop naming them before they go.

Not defended: another process of the same user that replaces `~/.pdd-kit`, or a folder in it, with a link during an install. The shell installers check for a linked data folder only at the start and before the final move.

## Tests

From a checkout with `npm ci` run in it, run one file, such as the `install.sh` tests:

```bash
node --test --test-force-exit tests/install.test.ts
```

The tests use fake releases and temporary folders, so they never touch your `~/.pdd-kit`. The Windows tests run only on Windows. To install real archives built from your branch with its installers, without publishing anything, run the release workflow by hand. See [Test a release without publishing](releasing.md#test-a-release-without-publishing).

<details>
<summary>Each test file, and what it covers</summary>

These test files cover the installers, setup and uninstall:

| Test | What it covers |
| --- | --- |
| `tests/install.test.ts` | `install.sh` with fake releases, `curl`, `gh`, `npm` and `git`: the record, updates, links, staging folders |
| `tests/install-windows.test.ts` | `install.ps1` and `install.cmd`, on Windows CI only |
| `packages/core/test/update.test.ts` | When `pdd-kit update` runs the installer, the arguments on both platforms, and what to do after failure |
| `packages/setup/test/uninstall.test.ts` | What `pdd-kit uninstall` removes, keeps and names, with and without `--purge`, and changes while it asks |
| `packages/setup/test/setup-windows.test.ts` | Setup and uninstall on Windows CI: `.cmd` agents, Amp's junction, the `PATH` entry |
| `packages/core/test/backends-install.test.ts` | The toolchain mark |

</details>
