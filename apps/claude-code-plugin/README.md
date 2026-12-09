# PDD Kit for Claude Code

The `pdd-kit` plugin adds PDD Kit's skills and tools to Claude Code. This guide shows you how to install the plugin, check it, and use it.

## What you get

- **The PDD Kit skills.** Ask Claude to verify, plan, or prove code. Claude loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`ast_grep`.** Structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. Claude Code lists it as `mcp__plugin_pdd-kit_pdd-kit__ast_grep`.
- **`pldb`.** A read-only MCP server that searches programming-language research papers.
- **The proof tools on `PATH`.** On macOS and Linux, a session-start hook adds the folders that `pdd-kit tool env` names, such as the pinned Verus. On Windows, the skills tell Claude how to set the `PATH`.

## Requirements

- Claude Code.
- Node.js 24.20 or later on your `PATH`.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes). Without the command, the skills still load, but the `pdd-kit` MCP server reports that `pdd-kit` is missing.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `claude` is on your `PATH`, setup installs the plugin for your user.
2. Restart Claude Code.

Setup adds PDD Kit's folder, `~/.pdd-kit/app` or your checkout, as the `pdd-kit` marketplace, and installs the plugin from it. If you install Claude Code later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal` (`-Minimal` on Windows), so that setup adds no marketplace.
2. Install the plugin from one of these two sources.

   - **From GitHub.** Run these commands:

     ```sh
     claude plugin marketplace add githubnext/pdd-kit
     claude plugin install pdd-kit@pdd-kit
     ```

     In a Claude Code session, `/plugin install pdd-kit --marketplace githubnext/pdd-kit` does the same. If the clone fails because GitHub needs your sign-in, run `gh auth login` and `gh auth setup-git`, then try again.

   - **From PDD Kit's folder or a checkout.** Run these commands, and replace `PDD_KIT_DIR` with the path of that folder:

     ```sh
     claude plugin marketplace add PDD_KIT_DIR
     claude plugin install pdd-kit@pdd-kit
     ```

</details>

## Check that it works

1. Show what the plugin provides:

   ```sh
   claude plugin details pdd-kit@pdd-kit
   ```

   The list of components shows the PDD Kit skills and two MCP servers.

2. In your project folder, list the MCP servers:

   ```sh
   claude mcp list
   ```

   `plugin:pdd-kit:pldb` shows `✔ Connected`. `plugin:pdd-kit:pdd-kit` shows `✔ Connected` when the `pdd-kit` command is installed.

In a folder that Claude Code has not opened, run `claude` there once and trust the folder first.

## Try it

Start Claude Code in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Claude loads the `pdd-kit-manual` skill. To try `ast_grep` alone, ask: "Use ast_grep to list every function in src/."

## Update

Claude Code loads a plugin from a local marketplace in place. So when the marketplace is PDD Kit's folder, run the PDD Kit installer again. The plugin updates at your next session. In a checkout, run `git pull`, then run the installer from the checkout.

If you installed the plugin from GitHub, run these commands:

```sh
claude plugin marketplace update pdd-kit
claude plugin update pdd-kit@pdd-kit
```

## Uninstall

`pdd-kit uninstall` removes PDD Kit. It also removes the plugin and the `pdd-kit` marketplace when that marketplace is this copy of PDD Kit.

To remove only the plugin, run these commands:

```sh
claude plugin uninstall pdd-kit@pdd-kit
claude plugin marketplace remove pdd-kit
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| `plugin:pdd-kit:pdd-kit` shows `✘ Failed to connect`, and its log says that `pdd-kit` is not on `PATH`. | Install PDD Kit. Then start Claude Code from a shell where `pdd-kit --version` works. |
| `plugin:pdd-kit:pdd-kit` shows `✘ Failed to connect`, and its log says that Node.js is not in an absolute folder on `PATH`. | Install Node.js 24.20 or later, and put its folder on your `PATH` as an absolute path. On Windows, write that entry without quotes, because the plugin skips quoted entries. Then start a new session. |
| `claude plugin marketplace add githubnext/pdd-kit` cannot clone the repository. | Store a GitHub credential with `gh auth login` and `gh auth setup-git`. On a machine without a GitHub SSH key, also set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1`. |

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the plugin that the marketplace names. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in [`apps/skills/core`](../skills/core).
- **`.plugin-root/skills/`** is a committed copy of [`apps/skills/core`](../skills/core), because a plugin installed from GitHub gets only its own folder. After you change a skill, run `npm run sync:skill-copies` from the repository root. `tests/plugins.test.ts` fails when a copy drifts.
- **`hooks/hooks.json`** runs `scripts/session-env.mjs` at session start, through `scripts/session-env`. That script runs `pdd-kit tool env --shell sh` in the project folder, and appends the exports to the file in `CLAUDE_ENV_FILE`. When `pdd-kit` is missing or fails, it writes nothing.
- **`scripts/pdd-kit-mcp.mjs`** starts `pdd-kit mcp` in your project folder, which Claude Code names in `CLAUDE_PROJECT_DIR`.
- **`scripts/pdd-kit.mjs`** finds `pdd-kit` for both scripts, only in the absolute folders on your `PATH`. It never looks in the project, so a project cannot supply its own command. When a `pdd-kit.mjs` is beside the command, as in a checkout's `bin/` or a Windows install, it runs that file with the same Node. Otherwise it runs the command by its absolute path. On Windows, a `pdd-kit.cmd` runs through `cmd.exe`, with lookup in the current folder turned off.
- **`scripts/pdd-kit-mcp` and `scripts/session-env`** are `sh` scripts that start Node. Claude Code starts the MCP server and the hook in your project folder, so `.mcp.json` and `hooks.json` name these scripts by absolute path. The scripts take Node from the first absolute folder on your `PATH` that has it. They skip relative entries such as `.`, and never look in the current folder.
- **On Windows**, Claude Code runs `pdd-kit-mcp.cmd`, which does the same and also skips `PATH` entries in quotes. It runs `session-env` in Git Bash. Without Git Bash, PowerShell prints the path of `session-env` instead, and the session starts as usual.
- **The plugin's `version`** follows the root `package.json`. Claude Code offers an update to an install from GitHub only when the version changes.

</details>
