# PDD Kit agent guidance

This file is for coding agents and maintainers who change this repository. Read the hard rules, then your area's guide. `CLAUDE.md` is a symbolic link to this file.

## Hard rules

- **One core, thin adapters.** Behavior lives in `packages/core` and `apps/skills/core`. An integration in `apps/<agent>/` only connects the core to its agent. It never forks a skill or reimplements a tool. Change a tool's name, parameters or text once, in `packages/core`.
- **Check the pinned tool, never docs or lists.** What a formal language supports comes from the pinned tool: run it, or read its source at the pin. Docs, memory and lists in this repository are not evidence. Each backend's `supports()` runs its pinned tool on the unit's existing files and turns the tool's errors into the refusal.
- **Install at the pin before you ask.** Install a missing or wrong-version tool at its pin before you call it. `packages/core/src/backends/install.ts` keeps one folder per tool and version under `~/.pdd-kit/tools` (or `PDD_KIT_TOOLS_HOME`). If an install fails, stop and report the tool, version, error and hosts. Never guess a fallback.
- **Pins live in code only.** Each pin has a SHA-256 checksum, an exact version or a Git commit in `packages/core` (see the [pin table](docs/agent-guides/core.md#pins-live-in-code-only)). Read a tool's source at its pin with `pdd-kit tool BACKEND source`, never from `main` or a README.
- **Skills name no pin and no single agent.** A skill tells an agent how to check the installed tool. It uses words that every agent can follow, such as "ask the person", never one agent's tool names.
- **Check each agent's format against the agent.** Check a plugin manifest, hook or configuration shape against a release of the agent, never from memory. Run the agent, or read its docs and source at that release.
- **Tests never touch the real home.** Tests use a temporary `HOME`, `PDD_KIT_TOOLS_HOME` and agent configuration folders, and never install into a real agent.
- **No AI attribution** in commits, tags, release notes or pull request bodies.

## Topic guides

- [project-and-development.md](docs/agent-guides/project-and-development.md): the repository map, the core's doors, the plugins' skill copies, and the runtime.
- [skills.md](docs/agent-guides/skills.md): the rules for a skill, and their tests.
- [core.md](docs/agent-guides/core.md): `packages/core`, the `pdd-kit` command, and the pin table.
- [ast-grep.md](docs/agent-guides/ast-grep.md): the `ast_grep` tool, its native module, and the `pdd-kit mcp` server.
- [installing.md](docs/agent-guides/installing.md): what the installers, setup and uninstall own and protect.
- [releasing.md](docs/agent-guides/releasing.md): versions, tags, and the release workflow.
