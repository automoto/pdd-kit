# PDD Kit for Copilot CLI

The `pdd-kit` plugin adds PDD Kit's skills and tools to GitHub Copilot CLI. This guide shows you how to install the plugin, check it, and use it.

## What you get

- **The PDD Kit skills.** Ask Copilot to verify, plan, or prove code. Copilot loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`ast_grep`.** Structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. The `pdd-kit` MCP server serves it.
- **`pldb`.** A read-only MCP server that searches programming-language research papers.

The plugin uses the [Agent Plugins](https://agent-plugins.org) format: `plugin.json`, `mcp.json`, and `skills/` in the `.plugin-root/` folder.

## Requirements

- Copilot CLI.
- Node.js 24.20 or later on your `PATH`.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes). Without the command, the skills still load, but the `pdd-kit` MCP server reports that `pdd-kit` is missing.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `copilot` is on your `PATH`, setup installs the plugin.
2. Restart Copilot CLI.

Setup adds PDD Kit's folder, `~/.pdd-kit/app` or your checkout, as the `pdd-kit` marketplace, and installs the plugin from it. If you install Copilot CLI later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal` (`-Minimal` on Windows), so that setup adds no marketplace.
2. Install the plugin from one of these two sources.

   - **From GitHub.** Run these commands:

     ```sh
     copilot plugin marketplace add githubnext/pdd-kit
     copilot plugin install pdd-kit@pdd-kit
     ```

     When GitHub needs your sign-in, Copilot CLI uses your Git credentials, then the GitHub account that you signed in to Copilot with.

   - **From PDD Kit's folder or a checkout.** Run these commands, and replace `PDD_KIT_DIR` with the path of that folder:

     ```sh
     copilot plugin marketplace add PDD_KIT_DIR
     copilot plugin install pdd-kit@pdd-kit
     ```

</details>

## Check that it works

1. Check that the plugin is enabled:

   ```sh
   copilot plugin list
   ```

   The list shows `pdd-kit@pdd-kit` as enabled.

2. Check that the skills and MCP servers are registered:

   ```sh
   copilot skill list
   copilot mcp list
   ```

   `copilot skill list` shows the PDD Kit skills under **Plugin skills**. `copilot mcp list` shows `pdd-kit` and `pldb` under **Plugin servers**.

## Try it

Start Copilot in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Copilot loads the `pdd-kit-manual` skill. To try `ast_grep` alone, ask: "Use ast_grep to list every function in src/." The answer comes from the `pdd-kit` MCP server.

## Update

Copilot CLI loads a plugin from a local marketplace in place. So when the marketplace is PDD Kit's folder, run the PDD Kit installer again. The plugin updates at your next session. In a checkout, run `git pull`, then run the installer from the checkout.

If you installed the plugin from GitHub, run these commands:

```sh
copilot plugin marketplace update pdd-kit
copilot plugin update pdd-kit
```

## Uninstall

`pdd-kit uninstall` removes PDD Kit. It also removes the plugin and the `pdd-kit` marketplace when that marketplace is this copy of PDD Kit.

To remove only the plugin, run these commands:

```sh
copilot plugin uninstall pdd-kit
copilot plugin marketplace remove pdd-kit
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| The `pdd-kit` MCP server does not start, and its log says that `pdd-kit` is not on `PATH`. | Install PDD Kit. Then start Copilot CLI from a shell where `pdd-kit --version` works. |
| `copilot plugin marketplace add githubnext/pdd-kit` cannot fetch the repository. | Check that your GitHub account can read `githubnext/pdd-kit`. Then run `/login` in Copilot CLI. |

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the plugin that the marketplace names. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in [`apps/skills/core`](../skills/core).
- **`.plugin-root/skills/`** is a committed copy of [`apps/skills/core`](../skills/core), because a plugin installed from GitHub gets only its own folder. After you change a skill, run `npm run sync:skill-copies` from the repository root. `tests/plugins.test.ts` fails when a copy drifts.
- **`scripts/pdd-kit-mcp.mjs`** starts `pdd-kit mcp` in your project folder, which Copilot names in `COPILOT_SESSION_CWD`. Copilot CLI starts a plugin's MCP server in the plugin folder, where `ast_grep` paths would resolve against the plugin.
- **`scripts/pdd-kit.mjs`** finds `pdd-kit`, only in the absolute folders on your `PATH`. It never looks in the project, so a project cannot supply its own command. When a `pdd-kit.mjs` is beside the command, as in a checkout's `bin/` or a Windows install, it runs that file with the same Node. Otherwise it runs the command by its absolute path. On Windows, a `pdd-kit.cmd` runs through `cmd.exe`, with lookup in the current folder turned off.
- **No session-start hook.** Copilot CLI hooks cannot set environment variables for later commands. To put the pinned Verus on the `PATH` of a Copilot session, start Copilot from a shell where you ran `eval "$(pdd-kit tool env)"`.
- **The plugin's `version`** follows the root `package.json`.

</details>
