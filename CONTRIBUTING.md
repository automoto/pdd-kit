# Contributing to PDD Kit

This guide is for developers who change PDD Kit's code, skills or docs. It shows how to prepare a checkout, run the tests, find the guide for each common task, and open a pull request.

- Contributions are [released](https://docs.github.com/site-policy/github-terms/github-terms-of-service#6-contributions-under-repository-license) to the public under the [project's open source license](LICENSE.md).
- This project follows a [Code of Conduct](CODE_OF_CONDUCT.md). When you take part, you agree to its terms.
- Report a security vulnerability as [SECURITY.md](SECURITY.md) says, not in a public issue.

## Before you start

- **A bug fix or a small docs change:** open a pull request.
- **A new feature or agent integration, or a change in how a skill or proof backend behaves:** open an [issue](https://github.com/githubnext/pdd-kit/issues) first. Agree on the approach before you write code.

## Prepare a checkout

You need these tools:

- [Node.js](https://nodejs.org) 24.20 or later, and Git.
- A stable [Rust](https://rustup.rs) toolchain with `cargo`, and a C compiler: GCC or Clang on Linux (on Debian and Ubuntu, `sudo apt install build-essential`), Xcode's command line tools on macOS (`xcode-select --install`), MSVC on Windows. They build the native module, the Rust code behind the `ast_grep` search tool.
- [ShellCheck](https://www.shellcheck.net), if you change a shell script in `scripts/`.

To prepare the checkout, run these commands:

```bash
git clone https://github.com/githubnext/pdd-kit.git
cd pdd-kit
npm ci                                                 # the dependencies of every workspace in apps/ and packages/
npm run build:native                                   # builds the native module; it takes a few minutes
npm run ensure --workspace @githubnext/pdd-kit-natives # prints "PDD Kit's native module loads."
```

`npm ci` does not build the native module. Run `npm run build:native` again after you pull a change to `packages/natives/`. Node.js runs the TypeScript files directly, so nothing else needs a build.

Keep PDD Kit's version at `0.0.0` in the checkout. Run `node scripts/release-version.mjs` to check it. Only the [release workflow](docs/agent-guides/releasing.md) sets the version in the archives, from a tag such as `0.0.1`.

## Run the tests

Run the same checks as continuous integration (CI):

```bash
npm run changelog:check
npm run typecheck
npm test
shellcheck scripts/*.sh   # when you change a shell script
```

Run them from the repository root. `npm test` runs every `*.test.ts` file in `tests/`, `packages/*/test/` and `apps/*/test/`, but not the type check. A passing run ends with `fail 0`. A test that cannot run on this machine skips, and its line ends with `#` and the reason. Without the native module, a test that needs it ends with this reason:

```text
# the native module isn't built: run `npm run build:native`
```

To run one test file, or the tests in it whose names match a pattern, run:

```bash
node --test --test-force-exit packages/core/test/ast-grep.test.ts
node --test --test-force-exit --test-name-pattern="NAME" packages/core/test/ast-grep.test.ts
```

Replace `NAME` with part of a test's name.

The tests use a temporary home folder and temporary agent configuration. They never install into your agents.

`npm test` gives each test file's process a temporary folder of its own, through `packages/core/test/support/hermetic.ts`. `TMPDIR` points to a link to that folder, as on macOS, where `/var` is a link to `/private/var`. The process removes the folder when it exits. On Linux and macOS it also removes the folder when SIGINT, SIGTERM or SIGHUP stops it, as Ctrl+C does. To run one file the same way, add `--import ./packages/core/test/support/hermetic.ts` to the `node --test` command.

That import clears Cargo and Rust build settings, such as `CARGO_TARGET_DIR`, `CARGO_BUILD_TARGET`, `CARGO_PROFILE_*`, `RUSTC_WRAPPER`, and `RUSTFLAGS`, so they cannot change test results. A real-Verus test still keeps its build under your `CARGO_TARGET_DIR`, through `ownTargetDir()` in `support/cargo-target.ts`. In a test, make a folder with `temporary()`, a `HOME` with `home()`, and a folder for a Unix socket with `shortSocketFolder()`. The hermetic-tests class guard fails a test that reads the runner's temporary folder, home or `CARGO_TARGET_DIR` directly.

## Where things live

The skills are in `apps/skills/core/`, and each agent's integration is in `apps/<agent>/`. The `pdd-kit` command, the proof backends and `ast_grep` are in `packages/core/`, with the native module in `packages/natives/`. Tests are in `tests/` and in each package's `test/` folder.

<details>
<summary>What each folder holds</summary>

| Folder | What it holds |
| --- | --- |
| `apps/skills/core/` | The skills: the instructions, in Markdown, that a coding agent follows to plan, prove and ship code |
| `apps/<agent>/` | One integration for each coding agent, such as `apps/atomic-extension/` for Atomic or `apps/codex/` for Codex. An integration adds the skills, the `ast_grep` tool and the `pdd-kit` command to its agent. For every agent and its folder, see [The integrations](docs/agent-guides/agent-integrations.md#the-integrations). |
| `packages/core/` | The `pdd-kit` command, the proof backends (`src/backends/`) and the `ast_grep` tool (`src/tools/`, `src/mcp/`) |
| `packages/natives/` | The native module: the Rust search engine behind `ast_grep` |
| `packages/setup/` | `pdd-kit setup` and `pdd-kit uninstall`, which add PDD Kit to each agent and remove it |
| `scripts/` | The installers (`install.sh`, `install.ps1`, `install.cmd`), the release scripts, and `sync-skill-copies.ts` |
| `tests/` | The tests that cover more than one package |
| `docs/agent-guides/` | The guides for contributors |

</details>

For every folder, see the [repository map](docs/agent-guides/project-and-development.md#repository-map). For how the parts work together, see [Architecture](docs/agent-guides/architecture.md).

## Common tasks

Find your task in this table:

| Task | Guide |
| --- | --- |
| Add a proof backend | [Add a backend](docs/agent-guides/backends.md#add-a-backend) |
| Add or change a skill | [Add a skill](docs/agent-guides/skills.md#add-a-skill) |
| Add an agent integration | [Add an agent integration](docs/agent-guides/agent-integrations.md#add-an-agent-integration) |
| Change a pinned proof tool | [Change a pinned tool](docs/agent-guides/core.md#change-a-pinned-tool) |
| Change the installer, setup or uninstall | [Installing and removing](docs/agent-guides/installing.md) |
| Describe a change for the next release | [Add a changelog entry](#add-a-changelog-entry) |
| Cut a release | [Prepare the changelogs](docs/agent-guides/releasing.md#prepare-the-changelogs), then [publish a release](docs/agent-guides/releasing.md#publish-a-release) |
| Fix a failed check on a pull request | [Debug a failing check](#debug-a-failing-check) |
| Run mutation testing on a proven unit | [Run mutation testing in CI](#run-mutation-testing-in-ci) |

After you add or change a skill, copy it into the plugins, then test:

```bash
npm run sync:skill-copies   # writes the plugins' copies of apps/skills/core/
npm test
```

Commit the plugins' copies with the skill. `npm test` fails while a copy differs from its skill.

Every change also follows the hard rules in [AGENTS.md](AGENTS.md).

### Run mutation testing in CI

Mutation testing of a proven unit takes many builds, so run it on GitHub's runners. Start the `mutate` workflow on your branch, with the unit's files and the files its check reads:

```bash
gh workflow run mutate.yml --ref BRANCH -f backend=lemmascript \
  -f files="packages/core/src/backends/tool-mark.ts" \
  -f inputs="packages/core/src/backends/tool-mark.test.ts" -f kinds="spec code"
```

The spec and code mutants each run on their own runner. Start one run for each unit you want tested. Each runner installs the backend's pinned tools, runs `pdd-kit tool BACKEND mutate`, and uploads its report as an artifact.

Each mutant check takes a minute or more, one at a time per runner. A full run of one kind can take hours. To split each kind's mutants across more runners, add `-f shards=N`, from 1 to 64. For example, `-f shards=15` splits 60 code mutants four to a runner.

To download the spec reports, run `gh run download RUN_ID -p 'mutate-spec-*'`. Then, in a checkout of the same commit, give `pdd-kit tool BACKEND spec-quality` every report, each with its own `--report`. It reads the parts as one run. A report counts there when each file it hashed is a regular file inside the project, reached through no link, and unchanged.

## Debug a failing check

Find the check's name on the pull request, and open its **Details** to read the job's log. To run the check on your machine, find its local command in this table. The install of the newest release runs only in CI.

<details>
<summary>Each check, what it runs, and its local command</summary>

A pull request runs only the test files that its change can affect. Those are files that import a changed file, directly or transitively, or name one such as a script or skill. Tests that list a folder's files always run. A change that no test reaches runs every test file.

Changes to `package.json`, a lockfile, `tsconfig.json`, `.github/`, the native module, or test support files run every test file. Pushes to `main`, the merge queue, and nightly runs execute every file before any change reaches `main`. The `plan the test runs` job lists the chosen files. It also runs `npm run changelog:check`. If a fragment fails, see [Add a changelog entry](#add-a-changelog-entry).

A pull request runs these checks:

| Check | What it runs | Run it locally |
| --- | --- | --- |
| `test (ubuntu-latest)` | Passes when every `test (ubuntu-latest, N/TOTAL)` runner passes. Each runner runs `npm ci`, the native build, the type check and its part of the test files; the first also runs ShellCheck, checks the committed trust gate and installs the newest release | The commands in [Run the tests](#run-the-tests) |
| `test (ubuntu-latest, newest Node, N/TOTAL)` | The same build, type check and part of the test files on the newest Node release, since `engines` in `package.json` lets people run any later Node. A pull request can merge while it fails, for now | The commands in [Run the tests](#run-the-tests), with the newest Node |
| `test (macos-latest, N/TOTAL)` | The same build, type check and part of the test files on macOS. A pull request can merge while it fails, for now | On macOS: the commands in [Run the tests](#run-the-tests) |
| `test (windows-latest, N/TOTAL)` | The same build, type check and part of the test files on Windows, but for the Windows tests that `install (windows-latest)` runs. A pull request can merge while it fails, for now | On Windows: the commands in [Run the tests](#run-the-tests) |
| `install (macos-latest)` | The tests of `scripts/install.sh` under macOS's bash 3.2, an install of the newest release, and the tests of the Atomic and Pi integrations | On macOS: `node --test --test-force-exit tests/install.test.ts`, then the Atomic and Pi tests as the next paragraph shows |
| `install (windows-latest)` | Passes when every `install (windows-latest, …)` runner passes. Six runners share the Windows tests of `scripts/install.ps1`, `scripts/install.cmd`, `pdd-kit setup` and the plugins' start scripts by test; one more installs the newest release and tests the Atomic and Pi integrations | The installer and setup tests run only in CI, because `install.ps1` changes the user's `PATH` in the registry. Read their output in the job's log. On Windows: `node --test --test-force-exit tests/plugins.test.ts`, then the Atomic and Pi tests as the next paragraph shows |
| `musl installs (Alpine, RUNNER)` | In an Alpine Linux container on x64 and on arm64, with no network: the install of each proof tool with no build for musl stops before it downloads anything. Then, with the network: the independent `lsc` bootstrap installs the pinned package. A pull request can merge while it fails, for now | With Docker: `docker run --rm --network none -v "$PWD:/repo" -w /repo node:24-alpine node --test --test-force-exit packages/core/test/musl-installs.test.ts` |
| `Analyze (LANGUAGE)` | CodeQL code scanning of `actions`, `csharp`, `javascript-typescript` or `rust` code. A pull request analyzes only the languages whose files it changes, and passes the others without analysis; `main` and the merge queue analyze all four | Open the alert on the pull request, or under **Security** > **Code scanning**, and fix the code it names |
| `dependency review` | Fails when the pull request adds a dependency with a known vulnerability of moderate severity or higher. A pull request that changes no manifest, lockfile or workflow passes without the review | Read the summary comment on the pull request, then update or remove that dependency |
| `build PLATFORM`, `install OS` and the other `release` jobs | The release build, on a pull request that changes release files: what the archives are built from (not its tests), the installers, or the release test | See [Test a release without publishing](docs/agent-guides/releasing.md#test-a-release-without-publishing) |
| `source install (…)` | An install from source with this checkout's installer, on a pull request that changes the installers or the native module | `PDD_KIT_SOURCE_TEST=sh node --test --test-force-exit tests/source-install.test.ts`, with Rust and a C compiler (it takes minutes) |

The install of the newest release uses this checkout's installer with the exact tag that `gh release list` returns, including a PDD Kit prerelease but excluding `tools-*` releases. If `gh` can't name a release tag, the job fails.

The `install matrix` workflow runs every night and on manual dispatch, never on pull requests. Its `pdd-kit (PLATFORM)` job installs the newest release, then installs with no options, both with this checkout's installer. Its `BACKEND (PLATFORM)` job installs pinned tools with their own install commands, proves one small unit, and refutes another. A job stays red until a fix closes the gap it found.

Pull requests that change `.github/workflows/install-matrix.yml` or `scripts/install-matrix.ts` run the workflow with `gh workflow run install-matrix.yml --ref BRANCH` and link the run. See [The install matrix](docs/agent-guides/backends.md#the-install-matrix). To run one `BACKEND (PLATFORM)` job locally outside your `~/.pdd-kit`, start with a fresh `HOME`: run `HOME="$(mktemp -d)"`. Then run `node scripts/install-matrix.ts PHASE BACKEND --project "$HOME/project"` for `install`, `prove`, `refute`, and `real-tests` (minutes to an hour).

The install jobs do not build the native module, so they skip the Atomic and Pi tests' `ast_grep` search. To run those tests as CI does, run:

```bash
npm ci
node --test --test-force-exit --test-skip-pattern="^ast_grep finds" apps/atomic-extension/test/extension.test.ts apps/pi-extension/test/extension.test.ts
```

</details>

## Add a changelog entry

If someone who uses PDD Kit can notice your change, include a changelog fragment in your pull request. Each fragment has its own filename, so contributors don't have to edit the same lines of `CHANGELOG.md`.

1. Create a uniquely named `.md` file in the `changelog.d/` folder beside the affected changelog. For example, use `packages/core/changelog.d/check-refutations.md` for the command or `changelog.d/install-tag.md` for the installer. For a change specific to one agent, use that agent's folder under `apps/`. For a shared skill, use `apps/skills/changelog.d/`, not each plugin's copy.
1. Describe what changes for the reader and what to do, if anything. See [Fragment format](#fragment-format). Leave version headings and summaries to the release maintainer.
1. From the repository root, run `npm run changelog:check`. It validates the fragments without writing any files. Fix any error it reports and commit the fragment with your change.

Optional: run `npm run changelog:remind -- --base origin/main` to compare your committed changes with `origin/main`. CI also warns about changes that might need a fragment. If the change is internal, you don't need one.

### Fragment format

Use each applicable heading once, in this order: `### Breaking Changes`, `### Added`, `### Changed`, `### Fixed`, `### Removed`, `### Security`. For breaking changes, include migration steps.

Write one bullet per change. End each bullet with a link to the issue or pull request. For example:

```markdown
### Fixed

- LemmaScript checks `pdd_refute` examples in tests without `pdd_spot`.
  ([#641](https://github.com/githubnext/pdd-kit/pull/641))
```

For external contributions, credit the author inside the parentheses after the pull request link. Use `by [@USERNAME](https://github.com/USERNAME)`. Replace `USERNAME` with the author’s GitHub login.

## Open a pull request

1. Keep it to one change, with tests for each behavior that it adds or fixes and a [changelog entry](#add-a-changelog-entry) if the behavior ships.
1. Write the title in [Conventional Commits](https://www.conventionalcommits.org) form, for example `fix(install): keep an existing PATH entry`.
1. Complete the pull request template: what changed, why, and how you tested it.
1. Make sure that every required check passes, and resolve each review thread.

A maintainer reviews the pull request and adds it to the merge queue, for example with `gh pr merge --auto --squash --match-head-commit SHA`. The queue merges each pull request onto the newest `main`, together with the others ahead of it, and runs the required checks on that result. It squash-merges the pull request only when they pass, so two changes that pass on their own but break together never reach `main`.
