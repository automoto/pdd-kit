# PDD Kit for Codex

PDD Kit adds its skills and tools to the Codex CLI in two parts: a plugin, and an MCP server. This guide shows you how to install them, check them, and use them.

## What you get

- **The `pdd-kit` plugin.** It adds the PDD Kit skills and `pldb`, a read-only MCP server that searches programming-language research papers. The plugin uses the [Agent Plugins](https://agent-plugins.org) format: `plugin.json`, `mcp.json`, and `skills/`.
- **The `pdd-kit` MCP server.** It serves `ast_grep`, structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages.

The plugin does not hold the `pdd-kit` server. `ast_grep` searches the folder its server starts in. Codex starts a plugin's local server in the plugin's cache folder, but a server added with `codex mcp add` starts in the folder where you run Codex.

## Requirements

- The Codex CLI.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes).
- A `pdd-kit` that serves MCP. To check, run this command:

  ```sh
  pdd-kit help mcp
  ```

  The command prints the help of `pdd-kit mcp`. If it reports that `pdd-kit` has no command `mcp`, run the installer again.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `codex` is on your `PATH`, setup adds the marketplace, the plugin, and the MCP server.
2. Restart Codex.

Setup adds the marketplace from `~/.pdd-kit/app` or from your checkout. If you install Codex later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal` (`-Minimal` on Windows), so that setup adds no marketplace of the same name.
2. Add the PDD Kit marketplace. To install from GitHub, run this command:

   ```sh
   codex plugin marketplace add githubnext/pdd-kit
   ```

   To install from a checkout instead, run this command, and replace `PDD_KIT_DIR` with the path of the checkout:

   ```sh
   codex plugin marketplace add PDD_KIT_DIR
   ```

3. Install the plugin:

   ```sh
   codex plugin add pdd-kit@pdd-kit
   ```

4. From your home folder, not from a project, add the `pdd-kit` MCP server:

   ```sh
   codex mcp add pdd-kit -- "$HOME/.local/bin/pdd-kit" mcp
   ```

   On Windows, use the absolute path of `pdd-kit.cmd` that the installer reports. With an absolute path, Codex never runs a `pdd-kit` that a project puts on a relative `PATH` entry, such as `.` or `node_modules/.bin`. The installed command takes Node.js only from an absolute `PATH` folder.

You can run each command again. Running `codex plugin add` again also refreshes Codex's copy of the plugin after the marketplace changes.

</details>

## Check that it works

1. List the MCP servers:

   ```sh
   codex mcp list
   ```

   The list shows `pdd-kit`, with the absolute path of the installed command and the argument `mcp`. It also shows `pldb` (`https://pldb.kirancodes.me/mcp`).

2. Start Codex in your project, and ask: "Use ast_grep to list every function in src/." The answer comes from the `pdd-kit` MCP server.

## Try it

Start Codex in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Codex loads the `pdd-kit:pdd-kit-manual` skill.

## Update

Run the PDD Kit installer again. Setup installs the plugin again, which refreshes Codex's copy. In a checkout, run `git pull`, then run the installer from the checkout.

To update by hand, run these commands:

```sh
codex plugin marketplace upgrade pdd-kit
codex plugin add pdd-kit@pdd-kit
```

A marketplace that you added from a checkout reads the checkout directly. So for a checkout, run `git pull` in it, and then run `codex plugin add pdd-kit@pdd-kit`.

## Uninstall

`pdd-kit uninstall` removes PDD Kit from Codex and from every other agent.

To remove PDD Kit from Codex only, run these commands:

```sh
codex mcp remove pdd-kit
codex plugin remove pdd-kit@pdd-kit
codex plugin marketplace remove pdd-kit
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| Setup says that Codex already has an MCP server named `pdd-kit` that runs another command. Or `codex mcp list` shows a `pdd-kit` command that is not an absolute path. | Run `codex mcp remove pdd-kit`. Then run `pdd-kit setup` again. |
| `pdd-kit help mcp` reports that `pdd-kit` has no command `mcp`. | Run the PDD Kit installer again. |

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`.agents/plugins/marketplace.json`**, at the repository root, is the marketplace. It offers one plugin, `pdd-kit`, from `apps/codex/.plugin-root`.
- **`.plugin-root/`** is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in `apps/skills/core`.
- **`.plugin-root/plugin.json`** names the plugin. Codex reads its display name and category from `extensions.com.openai.interface`.
- **`.plugin-root/mcp.json`** declares `pldb`, but not `pdd-kit`. Codex starts a plugin's local server in the plugin's cache folder, where `ast_grep` would search the plugin and not your project.
- **`.plugin-root/skills/`** holds a copy of `apps/skills/core`. Do not edit the copy. After you change a skill, run `npm run sync:skill-copies` from the repository root.

</details>
