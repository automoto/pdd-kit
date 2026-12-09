# PDD Kit for Droid

The `pdd-kit` plugin adds PDD Kit's skills and tools to Factory's Droid CLI. This guide shows you how to install the plugin, check it, and use it.

## What you get

- **The PDD Kit skills.** Ask Droid to verify, plan, or prove code. Droid loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`ast_grep`.** Structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. The `pdd-kit` MCP server serves it.
- **`pldb`.** A read-only MCP server that searches programming-language research papers.
- **The proof tools on `PATH`.** On macOS and Linux, a session-start hook adds the folders that `pdd-kit tool env` names, such as the pinned Verus. On Windows, the skills tell Droid how to set the `PATH`.

## Requirements

- Droid.
- Node.js 24.20 or later on your `PATH`.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes). Without the command, the skills still load, but the `pdd-kit` MCP server reports that `pdd-kit` is missing.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `droid` is on your `PATH`, setup installs the plugin for your user.
2. Restart Droid.

Setup adds PDD Kit's folder, `~/.pdd-kit/app` or your checkout, as a marketplace, and installs the plugin from it. Droid names a local marketplace after its folder, so the plugin is `pdd-kit@app` for `~/.pdd-kit/app`. If you install Droid later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal` (`-Minimal` on Windows), so that setup adds no marketplace.
2. Install the plugin from one of these two sources.

   - **From GitHub.** Run these commands:

     ```sh
     droid plugin marketplace add githubnext/pdd-kit
     droid plugin install pdd-kit@pdd-kit --scope user
     ```

     If the clone fails because GitHub needs your sign-in, run `gh auth login` and `gh auth setup-git`, then try again.

   - **From PDD Kit's folder or a checkout.** Add the marketplace, and list the marketplaces. Replace `PDD_KIT_DIR` with the path of that folder:

     ```sh
     droid plugin marketplace add PDD_KIT_DIR
     droid plugin marketplace list
     ```

     Droid registers the marketplace under the name of its folder, which the `MARKETPLACE` column shows. For example, a checkout in a folder named `pdd-kit` registers as `pdd-kit`. Install the plugin from that marketplace, and replace `MARKETPLACE_NAME` with its name:

     ```sh
     droid plugin install pdd-kit@MARKETPLACE_NAME --scope user
     ```

</details>

## Check that it works

In your project folder, run these commands:

```sh
droid plugin list
droid mcp list
```

`droid plugin list` shows the plugin as `Enabled`. `droid mcp list` connects to each MCP server. It shows `pldb` as `connected`, and `pdd-kit` as `connected` when the `pdd-kit` command is installed.

## Try it

Start Droid in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Droid loads the `pdd-kit-manual` skill. To try `ast_grep` alone, ask: "Use ast_grep to list every function in src/."

## Update

Droid keeps its own copy of the plugin. Setup updates the marketplace and that copy each time it runs. So to update, run the PDD Kit installer again. In a checkout, run `git pull`, then run the installer from the checkout.

To update the plugin by hand, run these commands:

```sh
droid plugin marketplace update MARKETPLACE_NAME
droid plugin update pdd-kit@MARKETPLACE_NAME
```

Replace `MARKETPLACE_NAME` with the marketplace's name. For an install from GitHub, the name is `pdd-kit`.

## Uninstall

`pdd-kit uninstall` removes PDD Kit. It also removes the plugin and the marketplace when that marketplace is this copy of PDD Kit.

To remove only the plugin, run these commands:

```sh
droid plugin uninstall pdd-kit@MARKETPLACE_NAME --scope user
droid plugin marketplace remove MARKETPLACE_NAME
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| `droid mcp list` does not show `pdd-kit` as `connected`, and the server's log says that `pdd-kit` is not on `PATH`. | Install PDD Kit. Then start Droid from a shell where `pdd-kit --version` works. |
| `droid mcp list` does not show `pdd-kit` as `connected`, and the server's log says that Node.js is not in an absolute folder on `PATH`. | Install Node.js 24.20 or later, and put its folder on your `PATH` as an absolute path. On Windows, write that entry without quotes, because the plugin skips quoted entries. Then start a new session. |
| `droid plugin marketplace add githubnext/pdd-kit` cannot clone the repository. | Store a GitHub credential with `gh auth login` and `gh auth setup-git`. |

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the plugin that the marketplace names. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in [`apps/skills/core`](../skills/core).
- **`.plugin-root/skills/`** is a committed copy of [`apps/skills/core`](../skills/core). Droid copies only the plugin's own folder, and skips symbolic links that lead out of it. After you change a skill, run `npm run sync:skill-copies` from the repository root. `tests/plugins.test.ts` fails when a copy drifts.
- **`hooks/hooks.json`** runs `scripts/session-env.mjs` at session start, through `scripts/session-env`. That script runs `pdd-kit tool env --shell sh` in the project folder, and appends the exports to the file that Droid names in `CLAUDE_ENV_FILE`. When `pdd-kit` is missing or fails, it writes nothing.
- **`scripts/pdd-kit-mcp.mjs`** starts `pdd-kit mcp` in your project folder, the folder that Droid runs in.
- **`scripts/pdd-kit.mjs`** finds `pdd-kit` for both scripts, only in the absolute folders on your `PATH`. It never looks in the project, so a project cannot supply its own command. When a `pdd-kit.mjs` is beside the command, as in a checkout's `bin/` or a Windows install, it runs that file with the same Node. Otherwise it runs the command by its absolute path. On Windows, a `pdd-kit.cmd` runs through `cmd.exe`, with lookup in the current folder turned off.
- **`scripts/pdd-kit-mcp` and `scripts/session-env`** are `sh` scripts that start Node. Droid starts the MCP server and the hook in your project folder, so `mcp.json` and `hooks.json` name these scripts by absolute path. The scripts take Node from the first absolute folder on your `PATH` that has it. They skip relative entries such as `.`, and never look in the current folder.
- **On Windows**, Droid runs `pdd-kit-mcp.cmd`, which does the same and also skips `PATH` entries in quotes. It runs `session-env.cmd` in place of `session-env`, which does nothing.
- **The plugin's `version`** follows the root `package.json`. Droid itself tracks installs by commit.

</details>
