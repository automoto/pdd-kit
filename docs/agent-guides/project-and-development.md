# Repository map and development

This guide is for contributors and coding agents who look for code in this repository. For how the parts work together at run time, see [Architecture](architecture.md).

PDD Kit's core is a set of skills, the `pdd-kit` command and one tool, `ast_grep`. The agent's terminal is the only interface.

## Repository map

The repository holds these folders and files:

```text
pdd-kit/
├── apps/
│   ├── atomic-extension/   # Atomic package (@githubnext/pdd-kit-atomic): the Pi extension on Atomic's API; pldb declared in its manifest
│   ├── pi-extension/       # Pi package (@githubnext/pdd-kit-pi): ast_grep and its terminal rendering, PATH, the skills, the pldb MCP server
│   ├── claude-code-plugin/ # Claude Code plugin in .plugin-root/: .claude-plugin/plugin.json, .mcp.json (pdd-kit mcp, pldb), hooks/hooks.json (session PATH), scripts/, skills/ copy
│   ├── copilot/            # Copilot CLI plugin (Agent Plugins format) in .plugin-root/: plugin.json, mcp.json, scripts/, skills/ copy
│   ├── droid-plugin/       # Droid (Factory) plugin in .plugin-root/: .factory-plugin/plugin.json, mcp.json, hooks/hooks.json (session PATH), scripts/, skills/ copy
│   ├── gemini/             # Gemini CLI extension in .plugin-root/: gemini-extension.json (pdd-kit mcp through scripts/pdd-kit-mcp, pldb), GEMINI.md, skills/ copy
│   ├── opencode-plugin/    # OpenCode 1 and 2 plugin (@githubnext/pdd-kit-opencode): ast_grep as a native tool, skills, pldb, pdd-kit on the shell's PATH
│   ├── codex/              # Codex plugin (Agent Plugins format) in .plugin-root/: plugin.json, mcp.json (pldb), skills/ copy; `codex mcp add` adds pdd-kit mcp
│   ├── amp-plugin/         # Amp directory plugin (@githubnext/pdd-kit-amp) in .plugin-root/: index.ts with ast_grep as a plugin tool, skills/ copy
│   ├── kiro-cli/           # Kiro power (Agent Plugins format) in .plugin-root/: plugin.json, mcp.json (pdd-kit mcp through scripts/pdd-kit-mcp, pldb), dev.kiro/INSTRUCTIONS.md, skills/ copy
│   └── skills/core/        # The skills (agentskills.io format), one source for every agent
├── packages/
│   ├── core/               # @githubnext/pdd-kit-core: proof backends and pins, plan check, workflow helpers, the ast_grep tool, the MCP server
│   │   ├── src/backends/   # Proof backends and registry.ts, which lists them
│   │   ├── src/mcp/        # The MCP server, with McpRoots.model/ and McpProgress.model/ beside it
│   │   └── bin/            # The pdd-kit command: pdd-kit.mjs, and the pdd-kit (sh), pdd-kit.ps1 and pdd-kit.cmd wrappers for an agent's PATH
│   ├── setup/              # @githubnext/pdd-kit-setup: pdd-kit setup and pdd-kit uninstall, with each agent's own commands
│   └── natives/            # @githubnext/pdd-kit-natives: the Rust napi-rs ast-grep module, with 62 grammars
├── bin/pdd-kit.mjs         # The pdd-kit command in a checkout (node bin/pdd-kit.mjs): runs packages/core/bin/pdd-kit.mjs
├── plans/                  # Guarantees by module and entrypoint, starting at __plan__.md
├── research/               # Evidence and proof strategies for the same modules, starting at __research__.md
├── scripts/                # install.sh, install.ps1 and install.cmd, the release scripts, and build helpers
├── tests/                  # Tests that cover more than one package: manifests, skills, installers
├── docs/agent-guides/      # The topic guides; AGENTS.md is their map
├── adr/                    # Architecture decision records
├── .claude-plugin/marketplace.json   # Claude Code marketplace: apps/claude-code-plugin/.plugin-root
├── .github/plugin/marketplace.json   # Copilot CLI marketplace: apps/copilot/.plugin-root
├── .factory-plugin/marketplace.json  # Droid marketplace: apps/droid-plugin/.plugin-root
└── .agents/plugins/marketplace.json  # Codex marketplace: apps/codex/.plugin-root
```

## Skill copies in plugins

A plugin from a Git marketplace gets only its own folder, and some agents skip symbolic links out of it. So each plugin holds committed copies from `apps/skills/core` and `apps/claude-code-plugin/.plugin-root/scripts`:

- **The skills:** Amp, Claude Code, Codex, Copilot CLI, Droid, Gemini CLI, Kiro CLI. Amp registers a plugin's skills only from inside the plugin.
- **`pdd-kit.mjs`**, **`pdd-kit-mcp.mjs`**, and **`agent-variables.mjs`**: Claude Code, Copilot CLI, Droid, Gemini CLI, Kiro CLI. `pdd-kit.mjs` finds the installed `pdd-kit`, and `pdd-kit-mcp.mjs` starts the MCP server. `npm run sync:skill-copies` writes `agent-variables.mjs` from the plugin entries in `scripts/sync-skill-copies.ts`. It holds the variable names for each agent's project folder and env file.
- **`pdd-kit-mcp` and `pdd-kit-mcp.cmd`**, which start `pdd-kit-mcp.mjs`: Claude Code, Droid, Gemini CLI, Kiro CLI.
- **`session-env`, `session-env.cmd` and `session-env.mjs`**, the session-start hook: Claude Code, Droid.

The copies follow these rules:

- After you change a core skill or one of these scripts, run `npm run sync:skill-copies`, then `npm test`. Its `tests/plugins.test.ts` fails while a copy differs from its source.
- The `pdd-kit-mcp` and `session-env` scripts find their `.mjs` file in their own `scripts/` folder. They run `node` only from absolute `PATH` folders, because some agents start them in the project folder. Kiro CLI starts `./scripts/pdd-kit-mcp` from its power folder.
- Each plugin's root, copies included, is a hidden `apps/<agent>/.plugin-root/` folder. Tools that collect skills from every `skills/` folder, such as `gh skill install`, skip hidden folders, so they see each skill once. `tests/plugins.test.ts` checks that no other visible `skills/` folder holds a skill.
- Each plugin's `version` follows the root `package.json`: `0.0.0` in the checkout, the [release tag](releasing.md#publish-a-release) in the archives.

## Runtime

- Node.js runs the TypeScript files directly, with type stripping. The contributor tests import Atomic, which requires Node.js 24.20 or later. There is no TypeScript build.
- npm workspaces hold `apps/*` and `packages/*`. `npm ci` installs them all.
- In a checkout, `npm run build:native` builds the native module, with Rust and a C compiler. `npm run ensure --workspace @githubnext/pdd-kit-natives` checks that the module loads (see [Build it from source](../../packages/natives/README.md#build-it-from-source)). Release archives include the built module.
- A backend is its folder under `packages/core/src/backends/`, an import and an entry in `registry.ts`. To add one, see [Add a backend](backends.md#add-a-backend).
