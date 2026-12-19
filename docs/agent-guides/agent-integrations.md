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
  - The plugins keep committed copies. A plugin from a Git marketplace, one that the agent copies from a repository such as `githubnext/pdd-kit`, gets only its own folder. Some agents also skip symbolic links that lead out of it.
  - The `plugins` list in [`scripts/sync-skill-copies.ts`](../../scripts/sync-skill-copies.ts) names the plugins that hold copies. After you change a skill, run `npm run sync:skill-copies`, then `npm test`. `tests/plugins.test.ts` is the test file that compares each copy with its source. Its test "every plugin with skill copies ships each core skill byte for byte" fails while a copy differs.
  - Some skills ship only in some plugins: `pdd-status` is the command for Codex, Copilot CLI and Kiro CLI, which have no other way to add it. Their one source is `apps/skills/.agent-only/`, a hidden folder, so tools that collect skills don't find them, and Atomic and Pi, which read `apps/skills/core` and have their own `/pdd-status`, never get them. A plugin's `agentSkills` field in `scripts/sync-skill-copies.ts` names the ones it ships, and `npm run sync:skill-copies` copies them beside the core skills.
  - The Atomic and Pi packages read `apps/skills/core` in a checkout and in a release archive. Their `prepack` script, [`scripts/vendor-skills.mjs`](../../scripts/vendor-skills.mjs), copies the skills into the package folder. The release workflow doesn't publish packages to a registry.
- **Hidden plugin roots.** Each plugin's root is `apps/<agent>/.plugin-root/`. Tools that collect skills from every `skills/` folder, such as `gh skill install`, skip hidden folders, so they see each skill once. `tests/plugins.test.ts` checks that no other visible `skills/` folder holds a skill.
- **One launcher.** The launcher is the set of scripts in [`apps/claude-code-plugin/.plugin-root/scripts`](../../apps/claude-code-plugin/.plugin-root/scripts) that start `pdd-kit` for a plugin. `npm run sync:skill-copies` copies them into the other plugins that need them.
  - `agent-variables.mjs` lists the variables in which the agents name the project folder (`projectDirVariables`) and the hook's file (`envFileVariables`). `npm run sync:skill-copies` writes it from the `plugins` entries, in their order. Do not edit it by hand.
  - `pdd-kit.mjs` finds the installed `pdd-kit` in the absolute folders on `PATH`. It skips relative entries such as `.`, and it does not add the current folder to the search. It does use an absolute `PATH` folder inside a project, so each absolute folder on `PATH` must be one that you trust. When a `pdd-kit.mjs` is beside the command, as in a checkout's `bin/` or a Windows install, it runs that file with the same Node. Otherwise it runs the command by its absolute path. On Windows, a `pdd-kit.cmd` runs through `cmd.exe`, with lookup in the current folder turned off.
  - `pdd-kit-mcp.mjs` starts the MCP server. It calls `pdd-kit.mjs`, which runs `pdd-kit mcp` in the project folder. `pdd-kit.mjs` takes that folder from the first of `projectDirVariables` that holds a value: `CLAUDE_PROJECT_DIR`, then `COPILOT_SESSION_CWD`. An empty variable counts as not set. Without either, it uses the folder that the agent starts it in.
  - `pdd-kit-mcp` (for `sh`) and `pdd-kit-mcp.cmd` (for Windows) start `pdd-kit-mcp.mjs`. They take Node from the first absolute folder on `PATH` that has it, and skip relative entries such as `.`. The `.cmd` script also skips entries in quotes. The Claude Code, Droid, Gemini CLI and Kiro CLI manifests name these scripts by path, never a bare `node`. Claude Code, Droid and Gemini CLI start the server in the project folder, where a bare `node` could run a program that the project ships.
  - `session-env` (for `sh`) and `session-env.cmd` (for Windows) start `session-env.mjs` for Claude Code and Droid. On macOS and Linux, it runs `pdd-kit tool env --shell sh` in the project folder and appends the exports to the file named by the first nonempty `envFileVariables` entry, today `CLAUDE_ENV_FILE`. The agent applies the exports to later shell commands. Windows skips this step. On all platforms the hook runs `pdd-kit tool progress hook session-start` and prints `{"systemMessage":"<notice>"}` when a newer stable PDD Kit is out, at most once a day. With no notice, or if Node or `pdd-kit` is missing, it prints nothing.
- **One progress hook.** `progress-hook` (for `sh`), `progress-hook.cmd` (for Windows) and `progress-hook.mjs`, in the same folder, run after tools in Copilot CLI and Gemini CLI and at session start in Codex. The hook runs `pdd-kit tool progress hook <agent>` in the project folder that `pdd-kit.mjs` finds, passes the agent's stdin through, and prints only what `pdd-kit` printed to stdout. It always exits `0`, and prints nothing when Node or `pdd-kit` is missing, so it never stops a tool call. `progress-hook.cmd` starts with one line that bash runs when it sources the file and cmd.exe skips as a label, so one command works in Gemini CLI's bash and PowerShell.
- **One version.** Keep each plugin's `version` at `0.0.0`, like the root `package.json`. The [release workflow](releasing.md) sets it to the tag in the release archives.

## Where each agent shows progress

Every integration draws the same status line from `.pdd-kit/state/progress.json`, rendered by `packages/core/src/progress/render.ts`. Each agent offers a different place to put it:

| Agent | Where the line shows | How it refreshes | Code |
| --- | --- | --- | --- |
| Atomic, Pi | The footer, and `/pdd-status` for the checklist | When the record changes, and after each tool | `progressDisplay()` in the extension |
| Claude Code, Copilot CLI | The agent's own status line, which `pdd-kit setup` adds after a yes | Each event, and every 5 seconds (`refreshInterval`) | `pdd-kit tool progress status-line <agent>` |
| Droid | The agent's own status line, which `pdd-kit setup` adds after a yes | After each model response; it has no timer | `pdd-kit tool progress status-line droid` |
| Codex | The footer, once the person turns on Codex's experimental status line and picks PDD Kit in `/statusline` | Every second | The `pdd_status` provider in `pdd-kit mcp` |
| Gemini CLI, Copilot CLI | A message in the chat after a tool runs, only when the line changed in that session | After each tool | The progress hook, `pdd-kit tool progress hook <agent>` |
| OpenCode | Beside the prompt (1.x), or in the prompt's footer (2.x), and `/pdd-status` for the checklist in a dialog | When the record changes | `progressDisplay()` in `tui-plugin.ts` for both slots |
| Amp | Amp's CLI status line, through an experimental API, and the palette command `PDD Kit: pdd-status` for the checklist in a dialog | When the record changes, and on `session.start`, `tool.result` and `agent.end` | `index.ts` |
| Kiro CLI | Only in the chat: the line `pdd-kit tool progress record` prints | Each recorded step | None: a power's hook output reaches only the model |

Atomic and Pi pass the current project folder after every tool call. If the folder changes, PDD Kit follows the new location. When the original folder disappears or is replaced and the host still reports the old path, the live line in Atomic, Pi, OpenCode and Amp asks the person to reload from the current project folder.

Atomic, Pi, OpenCode and Amp hide the completed bar five seconds after PDD Kit records `ship.done`, even when idle. Claude Code, Copilot CLI, Droid and Codex hide it on the first refresh at or after that deadline. This leaves chat messages and `/pdd-status` intact.

A plugin can't set the status line of Claude Code, Copilot CLI or Droid, so setup edits the person's own settings, and only after a yes (see [Claude Code](#claude-code)).

Every agent has a `/pdd-status` command for the checklist, or the nearest thing it allows. Where a plugin can show text without the model, the command does so and runs no model turn: Atomic and Pi (a panel), OpenCode 1 and 2 (a dialog), Amp (a dialog from its command palette, since its CLI has no plugin slash commands), Claude Code (a mod's pane, or text that only the person sees in `claude -p`) and Copilot CLI with its experimental features (an extension, which then offers a picker of what opens). Everywhere else, the command asks the model to run `pdd-kit tool progress show --format checklist`, or `pdd-kit tool progress open <number>` when a number follows the command, and repeat its output exactly: Droid, Gemini CLI, Kiro CLI (`/pdd-status`), Codex (`$pdd-status`, which inserts `$pdd-kit:pdd-status`) and Copilot CLI's skill `/pdd-kit:pdd-status`. No integration blocks the person's prompt with a hook to show it.

Each step and each answered question can also open the part of the chat where it happened (see [The progress record](core.md#the-progress-record) in the core guide). Atomic, Pi, OpenCode 1 and OpenCode 2 show it in their `/pdd-status` panel or dialog; in every agent, `pdd-kit tool progress show --format checklist --links` lists what opens and `pdd-kit tool progress open <number>` prints it. A chat is read on this machine, with the reader for the agent that wrote it, whichever agent opens it. Atomic's chats are the exception: they are read only inside Atomic, through its session API.

## Atomic

- `package.json` declares the extension (`index.ts`) and the `pldb` MCP server in its `atomic` field.
- `index.ts` registers the `ast_grep` tool. It offers the skills, and skips each skill that is already in `~/.agents/skills/`.
- When a session starts, `index.ts` puts PDD Kit's session environment on the shell's `PATH`.
- `index.ts` shows the project's verification progress in the footer with the core's `progressDisplay()` (`ctx.ui.setStatus`), redrawn after each tool runs and whenever the progress record changes. It adds nothing above the editor. Its `/pdd-status` command opens `progressPanel()` as an overlay (`ctx.ui.custom` with `overlay: true`). The checklist follows the record while open and closes on Esc or `q`. When the terminal shows links (`getCapabilities().hyperlinks`), the extension passes the TUI's `hyperlink`, and a step's files and a plan's links open on a click. Atomic's interactive mode is always fullscreen and opens a clicked link itself, with `xdg-open` on Linux, `open` on macOS and `rundll32` on Windows, so the extension passes `opensLinksItself: true`: in a WSL without `xdg-open`, the paths show as plain text. The extension's `tui` is a `RemoteComponentTui` whose `mode` reads `"regular"` even then, so Atomic doesn't use it.
- The panel's arrows, Enter and Page Up/Down are named through `matchesKey`, `p` pastes a step's chat link into the prompt (`ctx.ui.pasteToEditor`), and Atomic's own chats are read through the session store (`ctx.sessionManager.getSessionStore().load`, wrapped by `storedSessionReader`), whatever store the person chose.
- The package mirrors the Pi package on Atomic's API.

## Pi

- `package.json` declares the extension (`index.ts`) in its `pi` field.
- `index.ts` registers the `ast_grep` tool, with its terminal rendering, and the `pldb` MCP server. It offers the skills, and skips each skill that is already in `~/.agents/skills/`.
- When a session starts, `index.ts` puts PDD Kit's session environment on the shell's `PATH`.
- `index.ts` shows the project's verification progress as the Atomic package does: `progressDisplay()` in the footer, and `/pdd-status` for the `progressPanel()` overlay. Pi opens a clicked link itself only in fullscreen mode, so it passes `opensLinksItself: tui.mode === "fullscreen"`. Pi's chats are JSONL files, so the panel reads them with core's own Pi reader.

## Claude Code

- `.plugin-root/` holds `.claude-plugin/plugin.json`, `.mcp.json`, `hooks/hooks.json`, `scripts/` and the skill copies.
- `.mcp.json` declares `pdd-kit` (through `scripts/pdd-kit-mcp`) and `pldb`. Claude Code lists the tool as `mcp__plugin_pdd-kit_pdd-kit__ast_grep`.
- Its `plugins` entry in `scripts/sync-skill-copies.ts` names `CLAUDE_PROJECT_DIR` and `CLAUDE_ENV_FILE`. So `scripts/pdd-kit.mjs` takes the project folder from `CLAUDE_PROJECT_DIR`, and the hook writes to the file in `CLAUDE_ENV_FILE`.
- `hooks/hooks.json` runs the session-start hook through `scripts/session-env`. On Windows, Claude Code runs `session-env` in Git Bash for the update notice only. Without Git Bash, Claude Code runs hooks in PowerShell, where the quoted path prints rather than runs. The session starts as usual, without a notice.
- Claude Code offers an update to an install from GitHub only when the plugin's `version` changes.
- **Status line.** A plugin's settings can't set `statusLine` (Claude Code 2.1.341 keeps only `agent` from them). So the agent's entry in `packages/setup/src/agents.ts` has a `statusLine` field, and `packages/setup/src/status-line.ts` offers it after the plugin installs. Setup asks in a terminal, takes `--status-line yes|no` otherwise, and remembers a no. After a yes it writes `statusLine` to `$CLAUDE_CONFIG_DIR/settings.json`, else `~/.claude/settings.json`: `{"type":"command","command":"<pdd-kit> tool progress status-line claude","padding":0,"refreshInterval":5}`.
- **A status line already there.** Setup writes its command to `~/.pdd-kit/statusline/claude.json`, and `pdd-kit tool progress status-line` runs it first, with the same stdin, and prints PDD Kit's line under its output. Uninstall puts the original value back while `statusLine` is still the one setup wrote, and names a setting that changed since. On Windows, setup keeps an existing status line and adds nothing, because `pdd-kit` can't run another command line there.
- Claude Code sets `COLUMNS`, so the line fits the terminal. It runs the status line only in a trusted folder.
- **`/pdd-status`.** `hooks/hooks.json` names a hooks module, `hooks/pdd-status.js`, under `modules` (Claude Code 2.1.346 reads one per plugin). This mod is code that Claude Code loads in its own process. On `session.start` it registers the command with `$.command.register`, so the person types `/pdd-status`, not `/pdd-kit:pdd-status`. Its `command.run` hook runs `scripts/pdd-status` with `$.process.run`, in the plugin folder and with `$.process.hookEnv()`, whose `CLAUDE_PROJECT_DIR` tells `pdd-kit.mjs` the project. `scripts/pdd-status` (for `sh`) takes Node from the first absolute `PATH` folder, as `progress-hook` does, and `pdd-status.mjs` runs `pdd-kit tool progress show --format checklist`, with `--links` for `links`, or `open <number>` for a number. The mod shows the output in a pane (`$.ui.open`, drawn by its `ui.render` hook), which scrolls and closes on Esc. When the pane is narrower than the checklist, it runs the command again with `--width`, so `pdd-kit` shortens step names instead of wrapping their status. Where no pane can open, as in `claude -p`, it answers `{ text, isTextDisplayOnly: true }`, which the person sees and no request carries. No turn goes to the model either way. The registration leaves `immediate` off, so a `/pdd-status` typed during a turn waits for it, and its text stays out of requests. `claude plugin validate` reads the module and lists what it calls. Claude Code's docs say it loads no mods with `--safe-mode`, `--bare`, `disableAllHooks` or an organization's `allowManagedModsOnly`, and then `/pdd-status` doesn't exist. It isn't tested on Windows, where `$.process.run` can't start an `sh` script: there `/pdd-status` would say only that it can't show progress.

## Codex

- `.plugin-root/` holds `plugin.json`, `mcp.json`, `hooks/hooks.json`, `scripts/` and the skill copies, in the [Agent Plugins](https://agent-plugins.org) format. That format is a plugin layout that several agents read: `plugin.json`, `mcp.json` and `skills/` at the plugin's root.
- `plugin.json` names the plugin. Codex reads its display name and category from `extensions["com.openai"].interface`, and its hooks from the file that `extensions["com.openai"].hooks` names: Codex 0.178.0 finds `hooks/hooks.json` by itself only for a legacy plugin.
- **Update notice.** `hooks/hooks.json` runs `scripts/progress-hook session-start` on `SessionStart`. Codex sets `PLUGIN_ROOT` for the command and shows the person a `systemMessage`. The hook only checks for a notice. It never appends exports to an inherited `CLAUDE_ENV_FILE`. On Windows, `commandWindows` runs `progress-hook.cmd session-start` in PowerShell, Codex 0.178.0's default shell. The command does not support a `cmd.exe` fallback. Codex runs a plugin's hook only after the person trusts it in `/hooks`, and asks again when the plugin's files change, as an update changes them.
- `mcp.json` declares `pldb` only. Codex starts a plugin's local server in the plugin's cache folder, the copy of the plugin that Codex keeps for itself. There, `ast_grep` would search the plugin and not the project. So setup adds `pdd-kit mcp` as one of Codex's own servers, with `codex mcp add pdd-kit -- <absolute path of pdd-kit> mcp`.
- Setup runs `codex plugin marketplace add` with PDD Kit's folder, and `codex plugin add pdd-kit@pdd-kit`. Then it adds the `pdd-kit` server, only when Codex has none with that name.
- Setup counts a server named `pdd-kit` as its own only when the server's command resolves to this install's `pdd-kit` command. The server must also have the one argument `mcp`, and no environment or folder of its own.
- **`pdd-status`.** A Codex plugin can't add a slash command: Codex 0.177.4's slash commands are built in, and it reads no MCP prompts. So the plugin ships the `pdd-status` skill. The person types `$pdd-status`, picks it, and Codex inserts `$pdd-kit:pdd-status`. The skill asks the model to run `pdd-kit tool progress show --format checklist` and repeat its output exactly, so it costs a model turn, and the shell command goes through the session's sandbox and approvals. Its `agents/openai.yaml` sets `policy.allow_implicit_invocation: false`, so Codex leaves it out of the skills it offers the model on its own.
- **Status line.** `pdd-kit mcp` serves an MCP status-line provider for Codex's experimental `tui_extensions_statusline` feature (`packages/core/src/mcp/status-line.ts`). The `pdd_status` tool names the resource `ui://pdd-kit/statusline` in `_meta["openai/ui"].entrypoints`. Codex reads that resource about once a second, with its state in `_meta["com.openai/codex-statusline-state"]`, and the server answers with a UI tree that holds the line. The tool is hidden from the model (`_meta.ui.visibility: ["app"]`), and still listed in `/statusline`. Codex 0.177.1 declares no MCP `roots`, so the server reads the folder Codex names; for a client that declares them, status reads stay inside its roots ([The Codex status line](ast-grep.md#the-codex-status-line)). Only the person can turn the feature on and pick the provider, so setup leaves Codex's `config.toml` alone. The provider replaces Codex's own footer items.

## Copilot CLI

- `.plugin-root/` holds `plugin.json`, `mcp.json`, `scripts/` and the skill copies, in the [Agent Plugins](https://agent-plugins.org) format.
- `mcp.json` runs `node` with `${PLUGIN_ROOT}/scripts/pdd-kit-mcp.mjs`. `PLUGIN_ROOT` is the plugin's installation folder.
- Copilot CLI starts a plugin's MCP server in the plugin folder. Its `plugins` entry names `COPILOT_SESSION_CWD`, which `copilot help environment` describes as the session's working directory. So `scripts/pdd-kit.mjs` takes the project folder from it.
- The plugin has no session-start hook, because Copilot CLI hooks cannot set environment variables for later commands. To put the pinned Verus and `lsc` on the `PATH` of a Copilot session, start Copilot from a shell where you ran `eval "$(pdd-kit tool env)"`.
- **Progress hook.** `com.github.copilot/hooks/hooks.json` runs the progress hook after each tool (`postToolUse`). Copilot CLI 1.0.125 reads an Agent Plugins plugin's hooks only from that path, not from `hooks/hooks.json`. The hook runs in the plugin folder, so `pdd-kit` takes the project from the hook's stdin `cwd`. It prints `{"type":"progress","message":"<line>"}`, which stays in the chat, only when the line changed in that session.
- **`/pdd-status`.** Two parts, because Copilot CLI loads a plugin's extensions only with its experimental features on (`--experimental` or `/settings experimental on`), which only the person can turn on.
  - `com.github.copilot/extensions/pdd-status/` is an extension, which Copilot CLI 1.0.126 finds by that path, with no manifest field. `extension.json` declares the command, so Copilot starts the extension (`extension.mjs`) the first time the person runs `/pdd-status`, after it asks once whether to launch it. The extension starts in the project folder, and `status.mjs` runs `pdd-kit tool progress` through the plugin's `scripts/pdd-kit.mjs`. It shows the checklist with `session.log`, which no model request carries, then offers each row that opens in `session.ui.select`, and prints what the person picks. `/pdd-status links` shows the numbers, and `/pdd-status <number>` opens one.
  - The `pdd-status` skill gives `/pdd-kit:pdd-status` to everyone. A plugin's skill is always prefixed. It asks the model to run the command and repeat its output, and `disable-model-invocation: true` keeps the model from starting it on its own.
- **Status line.** As for Claude Code, setup offers `statusLine` in `$COPILOT_HOME/settings.json`, else `~/.copilot/settings.json`: `{"type":"command","command":"<pdd-kit> tool progress status-line copilot","refreshInterval":5}`. On Windows, Copilot runs the command with cmd.exe, so the path is in double quotes.

## Droid

- `.plugin-root/` holds `.factory-plugin/plugin.json`, `mcp.json`, `hooks/hooks.json`, `scripts/` and the skill copies.
- Droid copies only the plugin's own folder, and skips symbolic links that lead out of it.
- Droid starts the MCP server and the hook in the project folder. The hook appends shell exports to `CLAUDE_ENV_FILE` on macOS and Linux only. Droid shows the hook's `systemMessage` as a warning to the person, not the model.
- On Windows, Droid 1.33.0 runs `session-env` in Bash when available. Otherwise it rewrites `${DROID_PLUGIN_ROOT}` to `%DROID_PLUGIN_ROOT%` and uses `cmd.exe`, which finds `session-env.cmd`. Both launchers run only the update notice on Windows.
- Droid names a local marketplace after its folder, so the plugin is `pdd-kit@app` for `~/.pdd-kit/app`. Setup finds the marketplace by its source, and updates Droid's copy on each run.
- Droid tracks installs by commit.
- **`/pdd-status`.** `commands/pdd-status.md` is a markdown command, which Droid lists as `/pdd-status`. Droid 1.33.0 reads a plugin command's description from a first line that starts with `# `, and ignores frontmatter. It runs a command file with an execute bit as a script, whatever its name, so the file stays at mode `644`. Droid expands only `$ARGUMENTS` in it, not `` !`…` ``, so the body asks the model to run `pdd-kit tool progress show --format checklist`, or the command for `links` or a number, and repeat its output exactly. Droid gives a plugin no way to show text without the model.
- **Status line.** As for Claude Code, setup offers `statusLine` at the root of `~/.factory/settings.json`: `{"type":"command","command":"<pdd-kit> tool progress status-line droid","padding":0}`. Droid has no refresh timer, so the line changes after the next model response. Droid shows an error for a status line that prints nothing, so with no record it prints `⊢ PDD · No verification in progress`. Droid flags a command slower than half its 5-second limit, which is why `bin/pdd-kit.mjs` starts `status-line` and `hook` without loading the rest of `pdd-kit tool`. To check it without a login, run `droid statusline-probe` in a trusted folder.

## Gemini CLI

- `.plugin-root/` is the extension folder. It holds `gemini-extension.json`, `GEMINI.md`, `scripts/` and the skill copies.
- `gemini-extension.json` names the extension, its context file and its MCP servers. It names `scripts/pdd-kit-mcp` through `${extensionPath}`, which Gemini CLI fills in with the extension's absolute path. Gemini CLI starts the server in the project folder, and on Windows its command search looks in the current folder first.
- `GEMINI.md` is the context file. Keep it short, because Gemini CLI loads it into every session.
- Setup links the extension from the extension folder, because Gemini CLI records the folder that it runs in as trusted. A linked extension follows the folder, so a later run has nothing to do.
- **Progress hook.** `hooks/hooks.json` runs the progress hook after each tool (`AfterTool`), under the name `pdd-kit-progress`, with the command `. "${env:0}" gemini`. Gemini CLI runs a hook's command in bash, or in PowerShell on Windows. It fills in `${extensionPath}` without escaping, so a path in the command would run as code if the extension's folder name held a quote or `$(...)`. So the path reaches the shell only as data: the hook's `env` sets the variables `env` and `0` to `${extensionPath}${/}scripts${/}progress-hook.cmd`, and `"${env:0}"` reads `env` in bash and the environment variable `0` in PowerShell. Only `.`, with a quoted path, runs a file in both shells. `tests/config-agents.test.ts` fills in the variables as Gemini CLI 0.73.0 does, and runs the hook from a folder with such a name. The hook prints `{"systemMessage":"<line>"}`, which stays in the chat, with the percentage but not the bar's cells, which a screen reader would read out one by one, only when the line changed in that session, and `{}` otherwise. Gemini CLI shows a hook's stderr when its stdout is empty, so the hook never writes to stderr. A person turns it off with `/hooks disable pdd-kit-progress`.
- **`/pdd-status`.** `commands/pdd-status.toml` is a command, which Gemini CLI 0.73.0 lists as `pdd-status  [pdd-kit] …`, and names `/pdd-kit:pdd-status` only when a person's own command has the same name. Its prompt holds the words typed after it (`{{args}}`, as text) and asks the model to run `pdd-kit tool progress show --format checklist`, or the command for `links` or a number, and repeat its output exactly. It doesn't use `!{…}`, which would ask the person to allow the command each session and still need the model to repeat it. Gemini CLI prefixes an extension's skills, so the extension ships no `pdd-status` skill.

## Kiro CLI

- `.plugin-root/` is the power's folder, in the [Agent Plugins](https://agent-plugins.org) format. It holds `plugin.json`, `mcp.json`, `dev.kiro/INSTRUCTIONS.md`, `scripts/` and the skill copies.
- `plugin.json` names the power and lists the keywords that activate it.
- `mcp.json` declares `pdd-kit` and `pldb`. It names `./scripts/pdd-kit-mcp`, which Kiro resolves in the power's folder. Kiro adds a prefix to the server names when it installs the power.
- Kiro starts a power's MCP servers in the power's folder, and its MCP client names no project folder. So `dev.kiro/INSTRUCTIONS.md`, the overview that Kiro gives the agent, tells it to give `ast_grep` absolute paths.
- Kiro copies a power, so setup installs it again on each run. Setup records a fingerprint of the installed power, and removes only a power that matches it.
- **No progress display.** Kiro CLI 3.10.2 has no status line that a power can reach, and a power hook's output goes only to the model. So the person sees progress in the chat, as the line that `pdd-kit tool progress record` prints, and through `/pdd-status`. For the same reason Kiro CLI shows no update notice.
- **`/pdd-status`.** The power ships the `pdd-status` skill, which Kiro lists as `/pdd-status`. It asks the model to run `pdd-kit tool progress show --format checklist`, or the command for `links` or a number, and repeat its output exactly. The power has no `hooks.json`: Kiro drops a power with hooks, skills and servers too, in an untrusted workspace or a client that doesn't run hooks, and the TUI doesn't show a blocking hook's reason anyway. Kiro has no field that keeps the model from starting a skill on its own, so the skill's description says to use it only when the person asks.

## OpenCode

- `index.ts` is the OpenCode 1 plugin. It has a `tool` entry for `ast_grep` and a `shell.env` hook for the session environment. Its `config` hook adds the skills folder (`skills.paths`) and `pldb`.
- `server.ts` is the OpenCode 2 plugin: the same parts, through the `tool`, `skill` and `mcp` transforms and the shell's `create.before` hook.
- `shared.ts` finds the skills and reads their frontmatter. It converts the core's `ast_grep` parameters to the zod shape that OpenCode 1's `tool()` takes, so the parameters are written once, in `packages/core`.
- A `file://` URL names the folder, not a file. OpenCode 1 loads the package's `main` (`index.ts`), and OpenCode 2 loads its `exports["."]` (`server.ts`).
- Setup does not edit an `opencode.jsonc`. It prints the URL to add instead.
- **Status line.** `tui.tsx`, the package's `exports["./tui"]`, is the TUI plugin for both versions; `tui-plugin.ts` holds its logic, which the tests drive. Its default export is `{ id, tui, setup }`. OpenCode 1 calls `tui` and registers the `session_prompt_right` and `home_bottom` slots. OpenCode 2 calls `setup` and claims `prompt.footer.status` (in a session) and `home.footer.status`. `lineRoom` in `tui-plugin.ts` holds each place's room, measured live so that OpenCode's own labels stay whole. Under 20 columns the line is hidden, rather than cut to the plan's name. The line is drawn in the theme's muted colour, never with ANSI codes. What waits on the person is in the theme's warning colour, bold, and a stopped run in its error colour: only the phrase when the line fits whole, and the whole line when it is cut.
- OpenCode 1's TUI reads plugins only from `tui.json`, so setup adds the same URL to the `plugin` list in `~/.config/opencode/tui.json` too, and never edits a `tui.jsonc`. OpenCode 2.5.1 copies `tui.json` into `cli.json` (its `plugins` list) on its first start, so uninstall removes the URL from `cli.json` as well. With the URL in both files, each version loads the TUI plugin once.
- `opentui-jsx.d.ts` types only the JSX that `tui.tsx` uses, because OpenCode provides `@opentui/solid` and `solid-js` at run time. The root `tsconfig.json` includes `apps/*/**/*.tsx`, so the type check covers it.
- **`/pdd-status`.** Both versions register it from the TUI plugin, with no model turn; there is no server or config command of the same name, which OpenCode would list twice. Both list each recorded step under its stage and each answered question (`statusOptions`, from the core's `panelChecklist`), and open a step's card, then the chat around it once the core's reader finds it. OpenCode 1 (`registerStatusDialog`, from `tui`) adds a palette command with a `slashName` through `keymap.registerLayer`, and shows `DialogSelect` and `DialogAlert`. OpenCode 2 (`registerStatusCommand`, from `setup`) adds a `global` layer through `keymap.layer` whose command has `slash: { name: "pdd-status" }` and `palette: true`, and shows `ui.dialog.select` and `ui.dialog.confirm` at the `large` size, set again after each dialog because each one resets the size to medium. Its card is a confirm dialog, not an alert, because an alert's promise settles the same way on Enter, Esc and replacement: only Back (`true`) reopens the list. OpenCode 2's select gets no `search` function, which would hide the stage headings.

## Amp

- `.plugin-root/` is the folder that Amp loads. `index.ts` is the plugin's entry. It registers `ast_grep` with the core's description and parameters, and registers each skill in `.plugin-root/skills/`.
- Amp registers a plugin's skills only from inside the plugin's folder (or its cache folder), so the plugin holds skill copies.
- A plugin cannot add an MCP server. So setup adds `pldb` to Amp's settings with `amp mcp add`, only when Amp has no `pldb`. Setup removes `pldb` only when it added it.
- Setup links `~/.config/amp/plugins/pdd-kit` (or the same path under `$XDG_CONFIG_HOME`) to the plugin folder. On Windows, the link is a directory junction.
- `package.json` and `test/` are for development. Amp does not load them.
- **Status line.** `index.ts` shows the line with `amp.experimental?.createStatusItem()`, through the core's `progressDisplay()`. It creates the item only once a line exists, so a project with no record shows nothing. It redraws on `session.start`, `tool.result` and `agent.end`, and when the record changes. The person approved this experimental API; if Amp removes it, the status line is absent.
- **Update notice.** A single `session.start` handler refreshes the status line and calls `amp.ui.notify` when an update notice is due. Without the experimental API, the handler still shows notices.
- **`pdd-status`.** Amp's CLI has no slash commands for plugins, so `index.ts` registers a command palette command with `amp.registerCommand("pdd-status", { title: "pdd-status", category: "PDD Kit" })`, which the palette (`Ctrl+O`) lists as `PDD Kit: pdd-status`. Its handler shows the core's checklist (`progressView().checklist`, read in-process like the status line, so no program starts) in `ctx.ui.confirm`, whose message is Markdown: the checklist sits in a code block, fenced with more backticks than any run inside it. `amp plugins exec` has no dialogs: it answers the confirm with `false`.

## Add an agent integration

Before you start, open an issue, as [Contributing](../../CONTRIBUTING.md#before-you-start) asks, and [prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout).

1. Add the folder `apps/<agent>/`. For a marketplace plugin, put the plugin in `apps/<agent>/.plugin-root/`, in the format that the agent reads. Copy the closest plugin in [The integrations](#the-integrations), and change what the agent needs. For the Agent Plugins format, copy `apps/copilot/.plugin-root/`. A plugin root holds:
   - the manifest, such as `plugin.json`, with the `name` `pdd-kit` and the root `package.json`'s `version`;
   - the MCP file, such as `mcp.json`, which declares `pldb` at `https://pldb.kirancodes.me/mcp`. Write its `pdd-kit` entry after you choose how to start it in step 3;
   - `hooks/hooks.json`, only if the agent's session-start hooks can set environment variables for later commands, as Claude Code's and Droid's can. The hook writes to the file that the agent names in a variable, such as `CLAUDE_ENV_FILE`. Name that variable as `envFileVariable` in the plugin's entry in step 5. The hook starts `pdd-kit` in the project folder that `pdd-kit.mjs` finds, by the rule in step 3;
   - `skills/` and `scripts/`, which `npm run sync:skill-copies` writes in step 5.

   A marketplace plugin needs no `package.json`. The Atomic, Pi, OpenCode and Amp integrations have one, for their TypeScript code.
2. For an agent that installs from a marketplace, add a marketplace file. Put it at the path that the agent reads, such as `.github/plugin/marketplace.json` for Copilot CLI. Copilot CLI's file has this shape:

   ```json
   {
     "name": "pdd-kit",
     "owner": { "name": "GitHub Next" },
     "plugins": [{ "name": "pdd-kit", "source": "./apps/<agent>/.plugin-root" }]
   }
   ```

   Claude Code, Codex and Copilot CLI then name the plugin `pdd-kit@pdd-kit`. Droid names a local marketplace after its folder instead, so setup finds it by its source, the folder that the marketplace was added from. To see how a new agent names a local marketplace, add the folder with the agent's own command, then list its marketplaces, as with `copilot plugin marketplace list`.

   Each marketplace file lists one plugin. The tests in step 7 read only the marketplace files that they name, and check that each lists one plugin. If the new agent reads a path that another agent already uses, such as `.agents/plugins/marketplace.json` for Codex, both agents get the same plugin root. That root must then work in both agents.
3. If the integration serves `ast_grep` through `pdd-kit mcp`, choose how the agent starts it. The Atomic, Pi, OpenCode and Amp integrations skip this step. They register `ast_grep` as the agent's own tool. The choice depends on the folder where the agent starts a plugin's MCP server:

   | The agent starts the server in | Do this | Like |
   | --- | --- | --- |
   | The project folder | Name `scripts/pdd-kit-mcp` in the MCP file through the variable that the agent sets to the plugin's folder, such as `${CLAUDE_PLUGIN_ROOT}/scripts/pdd-kit-mcp`. | Claude Code, Droid, Gemini CLI |
   | The plugin folder, and it names the project folder in a variable | Run `node` with `scripts/pdd-kit-mcp.mjs`. Name the variable as `projectDirVariable` in the plugin's entry in step 5. | Copilot CLI |
   | The plugin folder, and it names no project folder | Name `scripts/pdd-kit-mcp` by path. In the instructions that the plugin gives the agent, tell it to give `ast_grep` absolute paths, as Kiro CLI's `dev.kiro/INSTRUCTIONS.md` does. | Kiro CLI |
   | A cache folder | Leave `pdd-kit` out of the MCP file. The entry's `install()` adds `pdd-kit mcp` with the agent's own command, as the Codex entry does. | Codex |

   <details>
   <summary>Find the folder where the agent starts a server</summary>

   Read the agent's docs or source at a release, as [AGENTS.md](../../AGENTS.md#hard-rules) asks. To see it in the agent on macOS or Linux, add a temporary server to the plugin's MCP file.

   The server makes a new private folder, `~/.pdd-kit-probe`, and stops if that folder is already there. In the folder, it writes the folder that it starts in, and the names of its environment variables. It writes no values, because a variable can hold a credential. In Copilot CLI's format, the MCP file then has this shape:

   ```json
   {
     "mcpServers": {
       "folder-probe": {
         "type": "stdio",
         "command": "sh",
         "args": ["-c", "mkdir -m 700 \"$HOME/.pdd-kit-probe\" && pwd > \"$HOME/.pdd-kit-probe/folder\" && awk 'BEGIN { for (name in ENVIRON) print name }' > \"$HOME/.pdd-kit-probe/names\""]
       },
       "pldb": { "type": "streamable-http", "url": "https://pldb.kirancodes.me/mcp" }
     }
   }
   ```

   In this format, `stdio` starts a local command, and `streamable-http` connects to a URL. Other agents name the URL type in their own way, such as `http` for Claude Code and Gemini CLI. To load the plugin before the setup entry exists, add its folder with the agent's own commands. If the agent copies a local marketplace from the folder's last commit, as Droid does, commit first. A user guide's Install by hand section shows them, such as `copilot plugin marketplace add PDD_KIT_DIR`.

   Start a session in a project, then read `~/.pdd-kit-probe/folder` and `~/.pdd-kit-probe/names`. The agent reports that the server failed, because the command exits at once. A name such as `COPILOT_SESSION_CWD` can name the project folder. To see its value, check the agent's docs. Or remove `~/.pdd-kit-probe`, put `printenv NAME` in place of the `awk` command, and run the probe again. Then remove the temporary server, and the folder `~/.pdd-kit-probe`.

   </details>

4. Add an entry to the `agents` list in [`packages/setup/src/agents.ts`](../../packages/setup/src/agents.ts). Copy the entry of the closest agent, such as the Copilot CLI entry in the next folded section. Setup's table, and the call lists in its tests, follow the order of this list. Put the entry at the end, or next to an agent of the same kind. `pdd-kit setup --help` and its check of `--agents` names follow this list. The entry has these fields:
   - `id`: the name that `--agents` takes.
   - `label`: the agent's name in setup's table.
   - `program`: the agent's command, which setup looks for on `PATH`.
   - `check`: the command in the `Check` column of setup's table.
   - `afterwards`: the line in setup's `What's left` list, such as `Restart Copilot CLI.`
   - `platforms`: optional. The Node.js platform names that setup covers, such as `["linux", "darwin"]` for Kiro CLI. Without it, setup covers every platform.
   - `marketplace`: only for an agent that installs from a marketplace. It says how setup reads, adds and refreshes the agent's marketplace, as the next folded section shows. Mark such an entry `satisfies MarketplaceAgent`.
   - `statusLine`: only for an agent whose own settings take a status-line command that a plugin can't set, as Claude Code's, Copilot CLI's and Droid's do. It names the settings file, the shell the agent runs the command with, and the setting to write (see `StatusLine` in `packages/setup/src/status-line.ts`). Setup then offers PDD Kit's status line after the install, and uninstall puts back what was there. Add the agent to `pdd-kit tool progress status-line` in `packages/core/src/progress/agent-progress.ts` too.
   - `install()` and `uninstall()`: the agent's own commands. A marketplace agent's entry calls `addMarketplace()` and `removeMarketplace()`, which use its `marketplace`. Remove only what setup installed. When the agent keeps no record of where something came from, record it in setup's state, as the Kiro CLI and Amp entries do. That state is the `state` argument of `install()` and `uninstall()`, a `SetupState` that setup saves in `~/.pdd-kit/setup.json`. Add a field for the agent to `SetupState` in [`packages/setup/src/machine.ts`](../../packages/setup/src/machine.ts).

   <details>
   <summary>How an entry's code works</summary>

   - `install(program, machine, state)` and `uninstall(program, machine, state)` return an `Outcome`. In setup, `done(TEXT)` puts `TEXT`, such as `installed`, in the `Result` column of its table, and `failed(WHY)` puts `failed: WHY` there. After a `failed(WHY)`, setup exits with status `1`. Uninstall prints `TEXT`, such as `nothing to remove`. After a `failed(WHY)`, it keeps the `pdd-kit` command and exits with status `1`.
   - `program` is an `AgentProgram`, in `packages/setup/src/machine.ts`. It runs the agent's command from the first absolute `PATH` folder that has it, with no shell. On Windows, a `.cmd` program runs through `cmd.exe`.
     - `program.query(...ARGS)` is for commands that only read. It runs even with `--dry-run`, so give it no command that changes something. It returns the status, `stdout` and `stderr`.
     - `program.change(ARGS, { cwd, nothingThere })` changes something. It returns `true` when the command exits `0`, and prints the command's output when it fails. With `--dry-run`, it prints the command and runs nothing. `nothingThere` is a pattern for the output of a removal that found nothing to remove, which counts as done.
   - `machine` is a `Machine`. It names PDD Kit's folder (`app`), the installed `pdd-kit` command (`command`), and three more folders: `home`, `configHome` (`XDG_CONFIG_HOME`, else `~/.config`) and `dataHome` (`~/.pdd-kit`). It also has `platform`, `env`, `dryRun`, and `say(LINE)`, which prints a progress line.
   - A `Marketplace` has these parts:
     - `holder(program, machine)` reads the agent's marketplace list. It returns `{ holder: "ours", name }` when the marketplace that serves this PDD Kit is there. Otherwise it returns `{ holder: "other" }`, `{ holder: "none" }` or `{ holder: "unknown" }`.
     - `add(program, machine)` adds PDD Kit's folder as a marketplace. It returns `{ name }`, the name that the agent gives it, or a failure.
     - `refresh(program, name)`: optional, for an agent that copies the plugin from the marketplace, as Droid does. It brings the copy up to date.
     - `removeCommand`: optional, the command that removes another source's marketplace named `pdd-kit`. Setup quotes it when it stops for that marketplace.
   - For an agent that names the marketplace `pdd-kit`, build `marketplace` with `namedMarketplace(READ)`:
     - `READ(program)` reads the agent's list. It returns `{ found, root }`: whether the list has a marketplace named `pdd-kit`, and the folder that it comes from, when the list shows one. `root` is optional. It returns `undefined` when it cannot read the list.
     - `jsonListing(ROOT)` is a `READ` for a JSON list. It runs `plugin marketplace list --json`, finds the entry named `pdd-kit`, and calls `ROOT(entry)` for its folder. For example, Copilot CLI's entry has a `source` such as `Local: FOLDER`.
     - `codexListing` is a `READ` for Codex's text list, which has a row of name and folder for each marketplace.
     - For a list in another form, write a `READ` like `codexListing`.
   - For an agent that names a local marketplace in another way, write a whole `Marketplace`. Droid names a local marketplace after its folder, so `droidMarketplace` finds it by `local:<folder>`.
   - `MarketplaceAgent` is an `Agent` with its `marketplace` set.
   - `addMarketplace(program, machine, this)` returns `{ name }`, the marketplace's name, or the failure that stops the install. `removeMarketplace(program, machine, this, name => STEPS)` runs the removal steps for that name, only when the marketplace is this PDD Kit's.
   - All of these are in `packages/setup/src/agents.ts`, beside the entries. The test `a new marketplace agent brings its own marketplace reader and steps, and the shared marketplace helpers need no change`, in `packages/setup/test/setup.test.ts`, builds a whole marketplace agent with its own `marketplace`.

   The Copilot CLI entry is the shortest marketplace entry:

   ```ts
   {
     id: "copilot",
     label: "Copilot CLI",
     program: "copilot",
     check: "copilot plugin list",
     afterwards: "Restart Copilot CLI.",
     marketplace: namedMarketplace(jsonListing(market => /^Local: (.+)$/.exec(String(market.source))?.[1])),
     install(program, machine) {
       const market = addMarketplace(program, machine, this);
       if (!("name" in market)) return market;
       return program.change(["plugin", "install", `pdd-kit@${market.name}`]) ? done("installed") : failed("copilot plugin install failed");
     },
     uninstall(program, machine) {
       return removeMarketplace(program, machine, this, name => [
         ["plugin", "uninstall", "pdd-kit"],
         ["plugin", "marketplace", "remove", name, "--force"],
       ]);
     },
   } satisfies MarketplaceAgent,
   ```

   </details>
5. A plugin that holds its own copies of the skills or the launcher needs an entry in a list. Add it to the `plugins` list in [`scripts/sync-skill-copies.ts`](../../scripts/sync-skill-copies.ts). The Atomic, Pi and OpenCode integrations read `apps/skills/core`, so they have no entry. The entry has `root`, the plugin root's path from the repository root, such as `"apps/copilot/.plugin-root"`. Add the fields that apply:
   - `mcpLauncher: true`: the plugin starts `pdd-kit mcp`. It gets `pdd-kit-mcp.mjs` as well as `pdd-kit.mjs` and `agent-variables.mjs`, the two scripts shared with both hooks.
   - `mcpStartScripts: true`: the MCP file names `scripts/pdd-kit-mcp`. It gets `pdd-kit-mcp` and `pdd-kit-mcp.cmd`. These scripts start `pdd-kit-mcp.mjs`, so set `mcpLauncher` too.
   - `sessionHook: true`: the plugin runs `session-env` to set the shell environment and show an update notice at session start. It gets the shared launcher and the `session-env` scripts.
   - `progressHook: true`: the plugin runs the progress hook after each tool or with `session-start` for just the update notice. It gets the shared launcher and `progress-hook`, `progress-hook.cmd` and `progress-hook.mjs`. Add any new output shape to `pdd-kit tool progress hook` in `packages/core/src/progress/agent-progress.ts`.
   - `projectDirVariable`: the variable in which the agent names the project folder, such as `"COPILOT_SESSION_CWD"`.
   - `envFileVariable`: the variable that names the file for the hook's exports, such as `"CLAUDE_ENV_FILE"`.
   - `agentSkills`: skills from `apps/skills/.agent-only/` that the plugin ships beside the core skills, such as `["pdd-status"]` for an agent with no other way to add the `/pdd-status` command.

   Then run `npm run sync:skill-copies`. It copies the skills and the launcher, and writes `agent-variables.mjs` from the entries. A new variable needs no change to `pdd-kit.mjs` or `session-env.mjs`.
6. Run `git add` on the new files and the copies that `npm run sync:skill-copies` changed. [`scripts/release-version.mjs`](../../scripts/release-version.mjs) checks for `0.0.0` in tracked `package.json`, `plugin.json`, and `gemini-extension.json` files under `apps/`. If the manifest has another filename, add it to the script's list.
7. Add tests:
   - For a marketplace plugin whose MCP file starts `pdd-kit mcp`, a row in the `agents` list at the top of `tests/plugins.test.ts`. Copy the Claude Code, Copilot CLI or Droid row, and set its fields: `agent` (the label), `marketplace` (its path from the repository root), `manifest` and `mcp` (their paths from the plugin root), `root`, `mcpStart` and `sessionHook`. `root` is the variable that the agent sets to the plugin's folder, such as `${PLUGIN_ROOT}`. `mcpStart` is the command and its arguments in the MCP file that start `pdd-kit mcp`, such as `["node", "${PLUGIN_ROOT}/scripts/pdd-kit-mcp.mjs"]`. Set `sessionHook` to `true` when the plugin runs `session-env`, so that the tests check the hook. The tests check each field.
   - For another plugin, a test in `tests/config-agents.test.ts`, like the Codex, Gemini CLI and Kiro CLI tests. Such a test checks the manifest's `name`, and each server in the MCP file. For a marketplace, as for Codex, it also checks the marketplace's one plugin and its source.
   - For an integration with its own code, tests in `apps/<agent>/test/`, like the Atomic, Pi, OpenCode and Amp tests.
   - For a new variable in a `plugins` entry, add it to the expected lists in `the launcher's table of agent variables comes from the plugin entries, in their order`, in `tests/plugins.test.ts`. That test fails while `agent-variables.mjs` differs from the entries. The test `a new agent's plugin entry alone gives the launcher and the session hook its project-folder and env-file variables` shows a variable at work.
   - Setup and removal in `packages/setup/test/setup.test.ts` and `packages/setup/test/uninstall.test.ts`. Windows-only behavior, such as a `.cmd` program or a junction, goes in `packages/setup/test/setup-windows.test.ts`.

   <details>
   <summary>How the setup tests fake an agent</summary>

   The tests never run a real agent. `world()` in [`packages/setup/test/world.ts`](../../packages/setup/test/world.ts) makes a temporary home, and puts one fake agent for each `program` on `PATH`. Each fake is an `sh` script in the `fakes` list. It appends each call to `calls.log`, and prints what the real agent prints for the commands that setup reads, such as `plugin marketplace list --json`.

   1. Add a fake for the new `program` to `fakes`. Copy the fake of the agent whose entry you copied in step 4. To learn what the fake must print, run each read command of the entry with the real agent. For example, run `copilot plugin marketplace list --json`, and copy its output.
   2. In `setup.test.ts`, find the tests by their names, and change them:
      - `sets up PDD Kit for every agent on PATH with each agent's own commands`: add the new agent's calls to the expected list, in the order of the `agents` list.
      - `a second run updates what it set up, and adds nothing twice`: add the calls of a second run.
      - `never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source`: give the fake a `pdd-kit` from another folder. Check that the agent's row says `failed`, and that setup runs no change.
   3. For a new `SetupState` field, add a test like `keeps an Amp pldb server that was there before setup` or `counts the Kiro CLI power as its own only while every file is what setup installed`.
   4. In `uninstall.test.ts`, add the agent's removal calls to the expected list in `removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains`.

   The fakes are `sh` scripts, so these tests skip on Windows.

   </details>
8. Add the docs:
   - The agent's row in [Supported agents](../../README.md#supported-agents) in `README.md` and in [What setup does for each agent](../getting-started/installation.md#what-setup-does-for-each-agent).
   - The agent's `id` in the `--agents` names in both files' option tables.
   - The agent's name in the README's "How PDD Kit plugs into your agent" diagram.
   - The agent's name in installation.md's "Before you begin" and "Notes for each agent".
   - The agent's row in "Check your agent's integration" in [`docs/reference/verifying-your-install.md`](../reference/verifying-your-install.md#check-your-agents-integration).
   - A user guide, `apps/<agent>/README.md`, with the same sections as the other guides.
   - The agent's rows in the tables in [The integrations](#the-integrations), and a section in this page.
9. Check your work:

   ```bash
   npm run sync:skill-copies
   node scripts/release-version.mjs
   npm run typecheck
   npm test
   ```

   `release-version.mjs` exits `0` when the versions match `0.0.0`. `npm run typecheck` prints no errors, and `npm test` ends with `fail 0`.

   Then try the integration in the agent. Commit your changes first: some agents copy a local marketplace from the folder's last commit, as Droid does. In the checkout, run `./scripts/install.sh --agents ID`, where `ID` is the new `id`. That installs the `pdd-kit` command for the checkout, which the launcher needs, and runs setup for the agent. Then run the entry's `check` command.

   This run changes the agent's real settings. To remove the trial install, use the commands in the user guide's Remove section.

   Setup adds PDD Kit's folder, here your checkout, as a local marketplace. It never adds the GitHub repository. The installers pass `--agents` to setup, which checks the names, so they need no change. To try the install from GitHub before the change is on `main`, follow the agent's own docs for a marketplace from another branch.

In short, a new integration changes these files:

| File | When |
| --- | --- |
| `apps/<agent>/`, with its `README.md` | Always |
| `apps/<agent>/.plugin-root/` | The agent loads a plugin folder, as every agent but Atomic, Pi and OpenCode does |
| A marketplace file at the repository root | The agent installs from a marketplace |
| `packages/setup/src/agents.ts` | Always, for the entry. A marketplace agent's entry also has its `marketplace` |
| `packages/setup/src/machine.ts` | The entry records something in `SetupState` |
| `scripts/sync-skill-copies.ts`, with the copies and `agent-variables.mjs` that it writes | The plugin holds copies |
| `scripts/release-version.mjs` | The manifest has another file name |
| `tests/plugins.test.ts` or `tests/config-agents.test.ts` | The agent loads a plugin folder, by the kind of plugin |
| `apps/<agent>/test/` | The integration has its own code, as the Atomic, Pi, OpenCode and Amp integrations do |
| `packages/setup/test/world.ts`, `setup.test.ts` and `uninstall.test.ts` | Always |
| `packages/setup/test/setup-windows.test.ts` | The agent has Windows-only behavior, such as a `.cmd` program or a junction |
| `README.md`, `docs/getting-started/installation.md`, `docs/reference/verifying-your-install.md` and this page | Always |

## Test an integration

To prepare a checkout, see [Prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout). To run every test, run `npm test`. To run one file, run `node --test --test-force-exit FILE`. For example:

```bash
node --test --test-force-exit tests/plugins.test.ts
```

To run only the tests of the copies, the launcher and its start and hook scripts, run this command. The run ends with `fail 0`:

```bash
node --test --test-force-exit --test-name-pattern="every plugin|launcher|hook|start script" tests/plugins.test.ts
```

| Test | What it checks |
| --- | --- |
| [`tests/plugins.test.ts`](../../tests/plugins.test.ts) | The Claude Code, Copilot CLI and Droid marketplaces and manifests, the skill and script copies in every plugin, the launcher, start and hook scripts with their `PATH` rules, Copilot CLI's progress hook, and `/pdd-status`: Claude Code's mod and `scripts/pdd-status`, Copilot CLI's extension, Droid's command and the prompt each model gets |
| [`tests/config-agents.test.ts`](../../tests/config-agents.test.ts) | The Codex, Gemini CLI and Kiro CLI manifests and copies, Gemini CLI's progress hook and `/pdd-status` command, and the `codex mcp add` command in the Codex guide |
| [`packages/setup/test/setup.test.ts`](../../packages/setup/test/setup.test.ts) | What `pdd-kit setup` runs for each agent |
| [`packages/setup/test/uninstall.test.ts`](../../packages/setup/test/uninstall.test.ts) | What `pdd-kit uninstall` removes and keeps |
| [`packages/setup/test/setup-windows.test.ts`](../../packages/setup/test/setup-windows.test.ts) | Setup and uninstall on Windows CI |
| `apps/<agent>/test/` | The Atomic, Pi, OpenCode and Amp packages' own tests |
| [`packages/core/test/progress-agents.test.ts`](../../packages/core/test/progress-agents.test.ts) | `pdd-kit tool progress status-line` and `hook`, with each agent's stdin fields |
| [`packages/core/test/mcp.test.ts`](../../packages/core/test/mcp.test.ts) | `pdd-kit mcp`, with Codex's status-line provider |
