# PDD Kit contributor guide

For setup, tests, and guides by task, see [Contributing](CONTRIBUTING.md).

## Hard rules

Use these rules when you change the code or skills:

- **One core, thin adapters.** Put shared behavior in `packages/core` and skills in `apps/skills/core`. Keep agent names and tool versions out of shared skills.
- **Keep TLA+ models beside their source.** Put each unit's modules, configurations and `crosscheck/` in `<Module>.model/` at the nearest common source owner.
- **Check each agent's format against the agent.** Verify manifests, hooks, and settings against a released version.
- **Check language support** with the pinned tool or its exact source, not documentation, memory, or lists.
- **In `supports()`, run the tool on existing files only.** Report errors. Reject code the tool translates incorrectly.
- **Keep [pins](docs/agent-guides/core.md#pins-live-in-code-only) in code.** Install the exact version. If installation fails, stop. Report the tool, version, error, and download hosts.
- **Start programs by absolute path** through [program-launch.ts](packages/core/src/program-launch.ts).
- **Isolate tests.** Use temporary directories for `HOME`, `PDD_KIT_TOOLS_HOME`, and agent settings.

## Changelog

For user-visible changes, add a [changelog fragment](CONTRIBUTING.md#add-a-changelog-entry) for each affected app or package. Leave released entries unchanged.

## Before you push

Read [Review lessons](docs/agent-guides/review-lessons.md). Run the relevant tests and `npm run changelog:check`.
Do not include AI attribution in commits, tags, release notes, or pull requests.
