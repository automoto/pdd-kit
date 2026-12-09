# How each agent integration works

This guide is for contributors who change, test or add an agent integration. An integration is the package, plugin, extension or power that adds PDD Kit to one coding agent. For what a user does with each integration, see its user guide in `apps/<agent>/README.md`. For how the integrations fit into the rest of the repository, see [Architecture](architecture.md).

## The integrations

`pdd-kit setup` installs each integration with the agent's own commands. Each agent's entry is in [`packages/setup/src/agents.ts`](../../packages/setup/src/agents.ts).

| Agent | Folder | Kind | What setup runs | User guide |
| --- | --- | --- | --- | --- |
| Atomic | [`apps/atomic-extension`](../../apps/atomic-extension) | Atomic package `@githubnext/pdd-kit-atomic` | `atomic install` | [README](../../apps/atomic-extension/README.md) |
| Pi | [`apps/pi-extension`](../../apps/pi-extension) | Pi package `@githubnext/pdd-kit-pi` | `pi install` | [README](../../apps/pi-extension/README.md) |
| Claude Code | [`apps/claude-code-plugin`](../../apps/claude-code-plugin) | Marketplace plugin | `claude plugin marketplace add`, `claude plugin install --scope user` | [README](../../apps/claude-code-plugin/README.md) |
| Codex | [`apps/codex`](../../apps/codex) | Marketplace plugin, plus an MCP server | `codex plugin marketplace add`, `codex plugin add`, `codex mcp add` | [README](../../apps/codex/README.md) |
| Copilot CLI | [`apps/copilot`](../../apps/copilot) | Marketplace plugin | `copilot plugin marketplace add`, `copilot plugin install` | [README](../../apps/copilot/README.md) |
| Droid | [`apps/droid-plugin`](../../apps/droid-plugin) | Marketplace plugin | `droid plugin marketplace add`, `droid plugin install --scope user` | [README](../../apps/droid-plugin/README.md) |
| Gemini CLI | [`apps/gemini`](../../apps/gemini) | Linked extension | `gemini extensions link --consent` | [README](../../apps/gemini/README.md) |
| Kiro CLI | [`apps/kiro-cli`](../../apps/kiro-cli) | Power, on macOS and Linux only | `kiro-cli powers install` | [README](../../apps/kiro-cli/README.md) |
| OpenCode | [`apps/opencode-plugin`](../../apps/opencode-plugin) | Plugin `@githubnext/pdd-kit-opencode`, loaded by a `file://` URL | Edits the `plugin` list in `~/.config/opencode/opencode.json` | [README](../../apps/opencode-plugin/README.md) |
| Amp | [`apps/amp-plugin`](../../apps/amp-plugin) | Directory plugin `@githubnext/pdd-kit-amp` | Links the plugin folder; `amp mcp add pldb` when Amp has no `pldb` | [README](../../apps/amp-plugin/README.md) |

The marketplace plugins have a marketplace file at the repository root:

| Agent | Marketplace file | Plugin root |
| --- | --- | --- |
| Claude Code | [`.claude-plugin/marketplace.json`](../../.claude-plugin/marketplace.json) | `apps/claude-code-plugin/.plugin-root` |
| Codex | [`.agents/plugins/marketplace.json`](../../.agents/plugins/marketplace.json) | `apps/codex/.plugin-root` |
| Copilot CLI | [`.github/plugin/marketplace.json`](../../.github/plugin/marketplace.json) | `apps/copilot/.plugin-root` |
| Droid | [`.factory-plugin/marketplace.json`](../../.factory-plugin/marketplace.json) | `apps/droid-plugin/.plugin-root` |

## What every integration shares

- **One source for the skills.** The skills live in [`apps/skills/core`](../../apps/skills/core).
  - The plugins keep committed copies. A plugin from a Git marketplace gets only its own folder, and some agents skip symbolic links that lead out of it.
  - [`scripts/sync-skill-copies.ts`](../../scripts/sync-skill-copies.ts) lists the plugins that hold copies. After you change a skill, run `npm run sync:skill-copies`, then `npm test`. `tests/plugins.test.ts` fails while a copy differs from its source.
  - The Atomic and Pi packages read `apps/skills/core` in a checkout. Their `prepack` script, [`scripts/vendor-skills.mjs`](../../scripts/vendor-skills.mjs), copies the skills into a published package.
- **Hidden plugin roots.** Each plugin's root is `apps/<agent>/.plugin-root/`. Tools that collect skills from every `skills/` folder, such as `gh skill install`, skip hidden folders, so they see each skill once. `tests/plugins.test.ts` checks that no other visible `skills/` folder holds a skill.
- **One launcher.** The launcher scripts live in [`apps/claude-code-plugin/.plugin-root/scripts`](../../apps/claude-code-plugin/.plugin-root/scripts). `npm run sync:skill-copies` copies them into the other plugins that need them.
  - `pdd-kit.mjs` finds the installed `pdd-kit` in the absolute folders on `PATH`. It skips relative entries such as `.`, and it does not add the current folder to the search. It does use an absolute `PATH` folder inside a project, so each absolute folder on `PATH` must be one that you trust. When a `pdd-kit.mjs` is beside the command, as in a checkout's `bin/` or a Windows install, it runs that file with the same Node. Otherwise it runs the command by its absolute path. On Windows, a `pdd-kit.cmd` runs through `cmd.exe`, with lookup in the current folder turned off.
  - `pdd-kit-mcp.mjs` starts `pdd-kit mcp` in the project folder. `pdd-kit.mjs` takes that folder from `CLAUDE_PROJECT_DIR` or `COPILOT_SESSION_CWD`, and otherwise uses the folder that the agent starts it in.
  - `pdd-kit-mcp` (for `sh`) and `pdd-kit-mcp.cmd` (for Windows) start `pdd-kit-mcp.mjs`. They take Node from the first absolute folder on `PATH` that has it, and skip relative entries such as `.`. The `.cmd` script also skips entries in quotes. The Claude Code, Droid, Gemini CLI and Kiro CLI manifests name these scripts by path, never a bare `node`. Claude Code, Droid and Gemini CLI start the server in the project folder, where a bare `node` could run a program that the project ships.
  - `session-env`, `session-env.cmd` and `session-env.mjs` are the session-start hook. The hook runs `pdd-kit tool env --shell sh` in the project folder, and appends the exports to the file in `CLAUDE_ENV_FILE`. When `pdd-kit` is missing or fails, it writes nothing.
- **One version.** Each plugin's `version` follows the root `package.json`. [`scripts/release-version.mjs`](../../scripts/release-version.mjs) checks and sets every tracked `package.json`, `plugin.json` and `gemini-extension.json` under `apps/`.

## Atomic

- `package.json` declares the extension (`index.ts`) and the `pldb` MCP server in its `atomic` field.
- `index.ts` registers the `ast_grep` tool. It offers the skills, and skips each skill that is already in `~/.agents/skills/`.
- When a session starts, `index.ts` puts PDD Kit's session environment on the shell's `PATH`.
- The package mirrors the Pi package on Atomic's API.

## Pi

- `package.json` declares the extension (`index.ts`) in its `pi` field.
- `index.ts` registers the `ast_grep` tool, with its terminal rendering, and the `pldb` MCP server. It offers the skills, and skips each skill that is already in `~/.agents/skills/`.
- When a session starts, `index.ts` puts PDD Kit's session environment on the shell's `PATH`.

## Claude Code

- `.plugin-root/` holds `.claude-plugin/plugin.json`, `.mcp.json`, `hooks/hooks.json`, `scripts/` and the skill copies.
- `.mcp.json` declares `pdd-kit` (through `scripts/pdd-kit-mcp`) and `pldb`. Claude Code lists the tool as `mcp__plugin_pdd-kit_pdd-kit__ast_grep`.
- The launcher takes the project folder from `CLAUDE_PROJECT_DIR`.
- `hooks/hooks.json` runs the session-start hook through `scripts/session-env`. On Windows, Claude Code runs `session-env` in Git Bash. Without Git Bash, Claude Code runs hooks in PowerShell, which prints the path of `session-env`, and the session starts as usual.
- Claude Code offers an update to an install from GitHub only when the plugin's `version` changes.

## Codex

- `.plugin-root/` holds `plugin.json`, `mcp.json` and the skill copies, in the [Agent Plugins](https://agent-plugins.org) format.
- `plugin.json` names the plugin. Codex reads its display name and category from `extensions["com.openai"].interface`.
- `mcp.json` declares `pldb` only. Codex starts a plugin's local server in the plugin's cache folder, where `ast_grep` would search the plugin and not the project. So setup adds `pdd-kit mcp` as one of Codex's own servers, with `codex mcp add pdd-kit -- <absolute path of pdd-kit> mcp`.
- Setup adds that server only when Codex has none named `pdd-kit`. It counts a server as its own only when it runs exactly `<command> mcp`.

## Copilot CLI

- `.plugin-root/` holds `plugin.json`, `mcp.json`, `scripts/` and the skill copies, in the [Agent Plugins](https://agent-plugins.org) format.
- `mcp.json` runs `node` with `${PLUGIN_ROOT}/scripts/pdd-kit-mcp.mjs`. Copilot CLI starts a plugin's MCP server in the plugin folder, so the launcher takes the project folder from `COPILOT_SESSION_CWD`.
- The plugin has no session-start hook, because Copilot CLI hooks cannot set environment variables for later commands. To put the pinned Verus on the `PATH` of a Copilot session, start Copilot from a shell where you ran `eval "$(pdd-kit tool env)"`.

## Droid

- `.plugin-root/` holds `.factory-plugin/plugin.json`, `mcp.json`, `hooks/hooks.json`, `scripts/` and the skill copies.
- Droid copies only the plugin's own folder, and skips symbolic links that lead out of it.
- Droid starts the MCP server and the hook in the project folder. The hook writes to the file in `CLAUDE_ENV_FILE`.
- On Windows, Droid runs `session-env.cmd`, which does nothing.
- Droid names a local marketplace after its folder, so the plugin is `pdd-kit@app` for `~/.pdd-kit/app`. Setup finds the marketplace by its source, and updates Droid's copy on each run.
- Droid tracks installs by commit.

## Gemini CLI

- `.plugin-root/` is the extension folder. It holds `gemini-extension.json`, `GEMINI.md`, `scripts/` and the skill copies.
- `gemini-extension.json` names the extension, its context file and its MCP servers. It names `scripts/pdd-kit-mcp` by absolute path. Gemini CLI starts the server in the project folder, and on Windows its command search looks in the current folder first.
- `GEMINI.md` is the context file. Keep it short, because Gemini CLI loads it into every session.
- Setup links the extension from the extension folder, because Gemini CLI records the folder that it runs in as trusted. A linked extension follows the folder, so a later run has nothing to do.

## Kiro CLI

- `.plugin-root/` is the power's folder, in the [Agent Plugins](https://agent-plugins.org) format. It holds `plugin.json`, `mcp.json`, `dev.kiro/INSTRUCTIONS.md`, `scripts/` and the skill copies.
- `plugin.json` names the power and lists the keywords that activate it.
- `mcp.json` declares `pdd-kit` and `pldb`. It names `./scripts/pdd-kit-mcp`, which Kiro resolves in the power's folder. Kiro adds a prefix to the server names when it installs the power.
- Kiro starts a power's MCP servers in the power's folder, and its MCP client names no project folder. So `dev.kiro/INSTRUCTIONS.md`, the overview that Kiro gives the agent, tells it to give `ast_grep` absolute paths.
- Kiro copies a power, so setup installs it again on each run. Setup records a fingerprint of the installed power, and removes only a power that matches it.

## OpenCode

- `index.ts` is the OpenCode 1 plugin. It has a `tool` entry for `ast_grep` and a `shell.env` hook for the session environment. Its `config` hook adds the skills folder (`skills.paths`) and `pldb`.
- `server.ts` is the OpenCode 2 plugin: the same parts, through the `tool`, `skill` and `mcp` transforms and the shell's `create.before` hook.
- `shared.ts` finds the skills and reads their frontmatter. It converts the core's `ast_grep` parameters to the zod shape that OpenCode 1's `tool()` takes, so the parameters are written once, in `packages/core`.
- A `file://` URL names the folder, not a file. OpenCode 1 loads the package's `main` (`index.ts`), and OpenCode 2 loads its `exports["."]` (`server.ts`).
- Setup does not edit an `opencode.jsonc`. It prints the URL to add instead.

## Amp

- `.plugin-root/` is the folder that Amp loads. `index.ts` is the plugin's entry. It registers `ast_grep` with the core's description and parameters, and registers each skill in `.plugin-root/skills/`.
- Amp registers a plugin's skills only from inside the plugin's folder (or its cache folder), so the plugin holds skill copies.
- A plugin cannot add an MCP server. So setup adds `pldb` to Amp's settings with `amp mcp add`, only when Amp has no `pldb`. Setup removes `pldb` only when it added it.
- Setup links `~/.config/amp/plugins/pdd-kit` (or the same path under `$XDG_CONFIG_HOME`) to the plugin folder. On Windows, the link is a directory junction.
- `package.json` and `test/` are for development. Amp does not load them.

## Add an agent integration

1. Add the integration's folder, `apps/<agent>/`. For a marketplace plugin, put the plugin in `apps/<agent>/.plugin-root/`.
2. Add an entry to the `agents` list in [`packages/setup/src/agents.ts`](../../packages/setup/src/agents.ts). An entry has an `id`, a `label`, the agent's `program`, a `check` command, an `afterwards` line, and `install()` and `uninstall()`. Use the agent's own commands. Remove only what setup installed.
3. If the plugin carries skill or launcher copies, add its root to the lists in [`scripts/sync-skill-copies.ts`](../../scripts/sync-skill-copies.ts). Then run `npm run sync:skill-copies`.
4. If the agent installs from a marketplace, add a marketplace file at the repository root.
5. Give the new `package.json` and plugin manifest the root `package.json`'s `version`, and add them to Git. `node scripts/release-version.mjs` checks every tracked manifest under `apps/`, and fails while one has another version.
6. Add tests: the copies and scripts in `tests/plugins.test.ts`, the manifest in `tests/config-agents.test.ts`, and setup and uninstall in `packages/setup/test/setup.test.ts` and `packages/setup/test/uninstall.test.ts`.
7. Add the user docs:
   - The agent's row in the README's table of what setup does, and in [What setup does for each agent](../getting-started/installation.md#what-setup-does-for-each-agent).
   - A user guide, `apps/<agent>/README.md`, with the same sections as the other guides.
   - A section in this page.

## Test an integration

To prepare a checkout, see [Prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout). To run every test, run `npm test`. To run one file, run `node --test --test-force-exit FILE`. For example:

```bash
node --test --test-force-exit tests/plugins.test.ts
```

| Test | What it checks |
| --- | --- |
| [`tests/plugins.test.ts`](../../tests/plugins.test.ts) | The Claude Code, Copilot CLI and Droid marketplaces and manifests, the skill and script copies in every plugin, and the launcher, start and hook scripts with their `PATH` rules |
| [`tests/config-agents.test.ts`](../../tests/config-agents.test.ts) | The Codex, Gemini CLI and Kiro CLI manifests and copies, and the `codex mcp add` command in the Codex guide |
| [`packages/setup/test/setup.test.ts`](../../packages/setup/test/setup.test.ts) | What `pdd-kit setup` runs for each agent |
| [`packages/setup/test/uninstall.test.ts`](../../packages/setup/test/uninstall.test.ts) | What `pdd-kit uninstall` removes and keeps |
| [`packages/setup/test/setup-windows.test.ts`](../../packages/setup/test/setup-windows.test.ts) | Setup and uninstall on Windows CI |
| `apps/<agent>/test/` | The Atomic, Pi, OpenCode and Amp packages' own tests |
