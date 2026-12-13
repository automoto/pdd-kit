# PDD Kit agent guidance

This file is for coding agents and maintainers who change this repository. Read the hard rules, then your area's guide. `CLAUDE.md` is a symbolic link to this file.

These words have one meaning here:

- **Plan:** the spec and proof steps for one unit, which the workflow skills write in `.pdd-kit/plans/<slug>/`.
- **Unit:** the function, module or protocol that a plan proves.
- **Proof backend:** the code that checks units of one language with one proof tool, such as Verus for Rust. Backends live in `packages/core/src/backends/<id>/`.
- **Pin:** the exact release of a proof tool that PDD Kit installs.
- **Refusal:** a backend's answer that it cannot take a unit, with the reason.

## Commands

`npm run build:native` needs Rust and a C compiler (see [CONTRIBUTING.md](CONTRIBUTING.md)). Run these commands from the repository root, with Node.js 24.20 or later:

```bash
npm ci && npm run build:native        # prepare a checkout; build the native module behind ast_grep
npm run typecheck && npm test         # the type check and the tests
node --test --test-force-exit FILE    # one test file
node bin/pdd-kit.mjs tool --help      # the pdd-kit command from the checkout
```

Replace `FILE` with a test file's path, such as `tests/skills.test.ts`. A passing run ends with `fail 0`. Each skipped test's line ends with `#` and the reason, such as a native module that is not built. For every check that CI runs, see [Debug a failing check](CONTRIBUTING.md#debug-a-failing-check). In this repository, `pdd-kit` means `node bin/pdd-kit.mjs`.

## Hard rules

- **One core, thin adapters.** Behavior lives in `packages/core` and `apps/skills/core`. An integration in `apps/<agent>/` only connects the core to its agent. It never forks a skill or reimplements a tool. Change a tool's name, parameters or text once, in `packages/core`.
- **Check the pinned tool, never docs or lists.** What a formal language supports comes from the pinned tool: run it, or read its source at the pin. Docs, memory and lists in this repository are not evidence. Each backend's `supports()` runs its pinned tool on the unit's existing files and turns the tool's errors into the refusal. Soundness checks are the one exception. They refuse input that the pinned tool accepts but translates wrongly, and they fail closed. For example, LemmaScript's checks refuse a closure that captures more than primitive `const` literals and primitive parameters, and a function that uses module-scope state. They also refuse a non-literal default parameter, a union field read outside the allowlist, and a unit that `lsc` warns about. They also refuse importing a function with a `//@ type` line on a parameter or its result. They also refuse a shared array or object mutation, and anything that could define or redefine a property.
- **Install at the pin before you ask.** Install a missing or wrong-version tool at its pin before you call it. The backends install a tool the first time that they need it, through [`packages/core/src/backends/install.ts`](packages/core/src/backends/install.ts). It keeps one folder per tool and version under `~/.pdd-kit/tools` (or `PDD_KIT_TOOLS_HOME`). To install one by hand, run `pdd-kit tool BACKEND knowledge`, then the install commands that it prints, in order. Its ready check exits `0` when the tools are ready, and its list of pinned tools names each download URL. If an install fails, stop and tell the person the tool, version, error and download hosts. Never guess a fallback.
- **Pins live in code only.** Each pin has a SHA-256 checksum, an exact version or a Git commit in `packages/core` (see the [pin table](docs/agent-guides/core.md#pins-live-in-code-only), and [Change a pinned tool](docs/agent-guides/core.md#change-a-pinned-tool)). Read a tool's source at its pin with `pdd-kit tool BACKEND source`, where `BACKEND` is `verus`, `lemmascript`, `pulse-c`, `pulse-csharp` or `tla`. Never read it from `main` or a README.
- **Skills name no pin and no single agent.** A skill tells an agent how to check the installed tool. It uses words that every agent can follow, such as "ask the person", never one agent's tool names.
- **Check each agent's format against the agent.** Check a plugin manifest, hook or configuration shape against a release of the agent, never from memory. Run the agent, or read its docs and source at that release.
- **Start programs only through `packages/core/src/program-launch.ts`.** The folder pdd-kit works in can hold a program of any name, and a program started by its bare name can come from that folder. Name the program by an absolute path with `resolveProgram`, `commandProgram`, `programAt` or `thisNode`, and start it with `spawnProgram`, `spawnProgramSync`, `execProgram` or `execProgramSync`. They never use a shell, run a `.cmd` or `.bat` file through cmd.exe with every word checked, and start bash only with `--norc` and `--noprofile`. `packages/core/test/class-guards/program-lookup.test.ts` fails on any other start, and its allowlist only shrinks.
- **Tests never touch the real home.** Tests use a temporary `HOME`, `PDD_KIT_TOOLS_HOME` and agent configuration folders, and never install into a real agent.
- **No AI attribution** in commits, tags, release notes or pull request bodies.

## Changelog

Record what people who install PDD Kit can notice. Keep one `CHANGELOG.md` per shipped package or app (`packages/*`, `apps/*`) and [one at the root](CHANGELOG.md) for the installer and other changes outside those folders. Skip version bumps, CI, publishing, automation, maintainer scripts and agent instructions unless they change what people get.

For each change, add `changelog.d/<name>.md` beside the affected changelog. Use a unique filename that doesn't start with a dot. Don't edit `## [Unreleased]` directly. If your branch already does, move the entry to a fragment when you rebase. For example, `packages/core/changelog.d/check-refutations.md` could contain:

```markdown
### Fixed

- LemmaScript checks `pdd_refute` examples even in a `.test.ts` file with no
  `pdd_spot` marker. ([#641](https://github.com/githubnext/pdd-kit/pull/641))
```

A fragment contains only subsection headings and `- ` entries. Include each heading at most once, with at least one entry. Keep continuation lines with the entry, without a blank line. Use these subsections, in this order:

- `### Breaking Changes`: changes that require migration. Say what to do instead.
- `### Added`: new features.
- `### Changed`: changes to existing behavior.
- `### Fixed`: bug fixes.
- `### Removed`: removed features.
- `### Security`: security fixes.

End each entry with a link to the issue or pull request. Credit external contributors by GitHub handle. Use these formats:

- Issue: `([#645](https://github.com/githubnext/pdd-kit/issues/645))`
- External contribution: `([#627](https://github.com/githubnext/pdd-kit/pull/627) by [@disamhembere](https://github.com/disamhembere))`

Run `npm run changelog:check` before opening a pull request. CI runs it too. Before a release, maintainers run `npm run changelog:collect` to move the fragments into `## [Unreleased]` in one pull request. See [Prepare the changelogs](docs/agent-guides/releasing.md#prepare-the-changelogs).

Never edit, append to, or delete a released section. A stable release must include every entry from its preceding prereleases under the same subsections, without repeating changes.

Write one summary per release, only in the root `CHANGELOG.md`, between the version heading and the first `###` heading, never under `## [Unreleased]`. Open with one sentence naming the theme. Cover all packages and apps without repeating changes. Group bullets by theme, with one change per bullet, a bold lead, the benefit and links to the main pull requests or issues at the end. If any changelog has `### Breaking Changes` for that version, add a `**Breaking change:**` line. Omit prerelease preambles and don't send readers to earlier notes.

## Topic guides

| You change | Read |
| --- | --- |
| How the parts connect | [architecture.md](docs/agent-guides/architecture.md) |
| The repository layout, the plugins' skill copies, or the runtime | [project-and-development.md](docs/agent-guides/project-and-development.md) |
| A skill | [skills.md](docs/agent-guides/skills.md) |
| `packages/core`, the `pdd-kit` command, or a pin | [core.md](docs/agent-guides/core.md) |
| A proof backend: routing, `supports()`, proof-tool installs | [backends.md](docs/agent-guides/backends.md) |
| An agent integration in `apps/<agent>/` | [agent-integrations.md](docs/agent-guides/agent-integrations.md) |
| The `ast_grep` tool, its native module, or `pdd-kit mcp` | [ast-grep.md](docs/agent-guides/ast-grep.md) |
| The installers (`scripts/install.*`), `pdd-kit setup` or `pdd-kit uninstall` | [installing.md](docs/agent-guides/installing.md) |
| Versions, tags or the release workflow | [releasing.md](docs/agent-guides/releasing.md) |
| Anything, before you push or open a pull request | [review-lessons.md](docs/agent-guides/review-lessons.md) |
