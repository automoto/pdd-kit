# Install PDD Kit

This guide shows developers how to install, update and remove PDD Kit in their coding agents. To check an install, see [Verify your install](../reference/verifying-your-install.md).

## What you install

PDD Kit has two parts on your machine:

- **The `pdd-kit` command.** The skills run it to install and check the proof tools.
- **One integration for each agent.** It gives the agent the PDD Kit skills, `ast_grep` and the `pldb` paper search.

The installer installs the command, then runs `pdd-kit setup`. Setup adds the integration to each agent that it finds.

## Before you begin

You need the following:

- macOS, Linux or Windows.
- [Node.js](https://nodejs.org) 24.20 or later, with `npm` on your `PATH`.
- One or more supported agents: Atomic, Pi, Claude Code, Codex, Copilot CLI, Droid, Gemini CLI, Kiro CLI, OpenCode or Amp.
- Optional: the [GitHub CLI](https://cli.github.com), signed in with `gh auth login`. The installer then downloads with your sign-in and verifies the build provenance.

## Run the installer

On macOS or Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run this command in PowerShell:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

When the installer finishes, do the steps in the `What's left` list that setup prints. Usually, you restart each agent.

### Choose options

The installer takes these options:

| macOS and Linux | Windows | What it does |
| --- | --- | --- |
| `--version TAG` | `-Version TAG` | Installs release `TAG`, such as `v0.2.0`, in place of the latest stable release. Use it to install a prerelease. |
| `--minimal` | `-Minimal` | Installs PDD Kit, but adds it to no agent. Run `pdd-kit setup` later. Do not use it with `--agents`. |
| `--agents LIST` | `-Agents LIST` | Adds PDD Kit only to the agents in `LIST`, comma-separated: `atomic`, `pi`, `claude`, `codex`, `copilot`, `droid`, `gemini`, `kiro`, `opencode`, `amp`. |
| `--dry-run` | `-DryRun` | Prints what the installer would change, and changes nothing. |
| `-h`, `--help` | | Prints the usage. |

On macOS or Linux, put the options after `bash -s --`:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex --dry-run
```

On Windows, run the installer as a script block, with the options after it:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,codex -DryRun
```

### Install with your GitHub sign-in

If GitHub asks for your sign-in to download, get the installer with the GitHub CLI. The installer then uses the same sign-in.

On macOS or Linux, run:

```bash
gh api repos/githubnext/pdd-kit/contents/scripts/install.sh -H "Accept: application/vnd.github.raw" | bash
```

On Windows, run this command in PowerShell, with any options after it:

```powershell
& ([scriptblock]::Create((gh api repos/githubnext/pdd-kit/contents/scripts/install.ps1 -H "Accept: application/vnd.github.raw" | Out-String)))
```

### Install from a checkout

To install a checkout of this repository in place, run the installer from it:

```bash
git clone https://github.com/githubnext/pdd-kit.git
cd pdd-kit
./scripts/install.sh
```

On Windows, run `scripts\install.cmd` in the checkout. The installer never updates a checkout. To update, run `git pull`, then the installer again.

### What the installer changes

The installer does these steps:

1. It finds the latest stable release, or the release that you name. It never picks a prerelease that you did not name.
1. It downloads the build for your machine and `SHA256SUMS`, and checks the SHA-256 of the build.
1. If the GitHub CLI is signed in, it also verifies the build provenance with `gh attestation verify`.
1. It unpacks the build next to `~/.pdd-kit/app`, installs the dependencies and checks that the native module loads.
1. It records each file that it installs. A later update or uninstall removes only those files.
1. It replaces `~/.pdd-kit/app`. If an earlier step fails, your earlier install stays.
1. It writes the `pdd-kit` command to `~/.local/bin`. On Windows, it uses `%LOCALAPPDATA%\pdd-kit\bin` and adds it to your user `PATH`.
1. It runs `pdd-kit setup`, unless you used `--minimal`.

If `~/.local/bin` is not on your `PATH`, the installer prints the line to add to your shell's startup file.

<details>
<summary>When the installer builds PDD Kit from source</summary>

The installer builds from source if the repository has no stable release, or no release is built for your machine. Linux with musl is an example.

A source build needs `git`. To build the native module for `ast_grep`, it also needs [Rust](https://rustup.rs) and a C compiler. Without them, PDD Kit installs without `ast_grep`, and the installer tells you how to add it later.

The installer clones the `main` branch next to `~/.pdd-kit/app` and builds it. Then it replaces `~/.pdd-kit/app` with the build, without the `.git` folder.

If you name a release with `--version`, and it has no build for your machine, the installer stops.

</details>

<details>
<summary>When the installer stops</summary>

The installer stops, and installs nothing, in these cases:

- `~/.pdd-kit/app` or the `pdd-kit` command exists, and the installer did not create it. The installer tells you what to move.
- `~/.pdd-kit` is a link, not a folder.
- A download fails, or a build does not match its SHA-256 or its provenance.

</details>

## What setup does for each agent

Setup finds each agent's command in an absolute `PATH` folder. Then it installs PDD Kit with the agent's own commands. It prints one row for each agent, with the result and a check command.

In the following table, `PDD_KIT_DIR` is `~/.pdd-kit/app`, or your checkout:

| Agent | What setup does | To load PDD Kit | Guide |
| --- | --- | --- | --- |
| **Atomic** | Runs `atomic install PDD_KIT_DIR/apps/atomic-extension`. | Start a new Atomic session. | [README](../../apps/atomic-extension/README.md) |
| **Pi** | Runs `pi install PDD_KIT_DIR/apps/pi-extension`. | Start a new Pi session. | [README](../../apps/pi-extension/README.md) |
| **Claude Code** | Adds `PDD_KIT_DIR` as the `pdd-kit` plugin marketplace. Installs the `pdd-kit` plugin for your user. | Restart Claude Code. | [README](../../apps/claude-code-plugin/README.md) |
| **Codex** | Adds the `pdd-kit` marketplace and plugin. Adds the `pdd-kit` MCP server, which serves `ast_grep`. | Restart Codex. | [README](../../apps/codex/README.md) |
| **Copilot CLI** | Adds the `pdd-kit` marketplace and installs the `pdd-kit` plugin. | Restart Copilot CLI. | [README](../../apps/copilot/README.md) |
| **Droid** | Adds `PDD_KIT_DIR` as a marketplace. Installs the `pdd-kit` plugin for your user. | Restart Droid. | [README](../../apps/droid-plugin/README.md) |
| **Gemini CLI** | Links the extension with `gemini extensions link --consent`. | Restart Gemini CLI. | [README](../../apps/gemini/README.md) |
| **Kiro CLI** | On macOS and Linux, installs the power with `kiro-cli powers install`. | Start a new Kiro CLI chat. | [README](../../apps/kiro-cli/README.md) |
| **OpenCode** | Adds the plugin's `file://` URL to the `plugin` list in `~/.config/opencode/opencode.json`. | Restart OpenCode. | [README](../../apps/opencode-plugin/README.md) |
| **Amp** | Links the plugin into `~/.config/amp/plugins/pdd-kit`. Adds the `pldb` MCP server, unless Amp already has a server with that name. | Run **thread: reload configuration**, or restart Amp. | [README](../../apps/amp-plugin/README.md) |

<details>
<summary>Notes for each agent</summary>

- **All agents.** Setup never replaces a `pdd-kit` plugin, extension, power or server from another source. The agent's row tells you how to remove it.
- **Codex.** Codex starts plugin servers in the plugin's cache folder. So setup adds `pdd-kit` as a Codex server, which searches the folder where you run Codex:

  ```bash
  codex mcp add pdd-kit -- "$HOME/.local/bin/pdd-kit" mcp
  ```

- **Droid.** Droid names a local marketplace after its folder. So the plugin is `pdd-kit@app` for `~/.pdd-kit/app`, and takes the folder name for a checkout. Setup updates the plugin copy on each run.
- **Gemini CLI.** The linked extension reads its folder in `PDD_KIT_DIR`. An update reaches Gemini CLI at the next session.
- **Kiro CLI.** Setup installs the power again on each run. Kiro starts the power's servers in its own folder, so give `ast_grep` absolute paths.
- **OpenCode.** Setup keeps the other entries in `opencode.json`. If your settings are in `opencode.jsonc`, setup does not edit them. Its row gives the URL to add.
- **Amp.** On Windows, the link is a directory junction.
- **OpenCode and Amp.** Their settings are in `~/.config`, or in `$XDG_CONFIG_HOME` if you set it.

</details>

## Run setup again

Setup updates what it added before. Run `pdd-kit setup` again in these cases:

- You installed another agent.
- You want to add or update PDD Kit in some agents only. Run `pdd-kit setup --agents claude,codex`. Setup then changes only those agents, and leaves the others as they are.

To see what setup would change, run `pdd-kit setup --dry-run`.

## Update

To update PDD Kit, run the installer again. It installs the latest stable release, and setup updates each agent.

The installer removes only the files that it installed earlier. A file that you added or changed stays in `~/.pdd-kit/app.old-…/app`. The installer prints the folder name.

If you installed from a checkout, do these steps:

1. In the checkout, run `git pull`.
1. Run the installer from the checkout again. It installs changed dependencies and runs setup.

## Uninstall

To remove PDD Kit, run:

```bash
pdd-kit uninstall
```

Uninstall first lists what it removes, with sizes, and what it keeps. Then you type `yes` to confirm.

Uninstall removes these items:

- Each agent's integration that points to this copy of PDD Kit, also one that you added by hand.
- The `pdd-kit` command.
- The files that the installer recorded in `~/.pdd-kit/app`, if they did not change, and then the empty folders.

<details>
<summary>What uninstall keeps</summary>

Uninstall keeps these items. It names each file and integration that it keeps:

- The proof tools in `~/.pdd-kit/tools`, so a later install does not download them again.
- Files that the installer did not put in `~/.pdd-kit/app`, or that changed.
- A checkout that you installed from, or a copy that an older installer made without a file record.
- Plugins, extensions, servers and settings from other sources.
- Your plans, which stay in your projects.

</details>

Uninstall takes these options:

| Option | What it does |
| --- | --- |
| `--dry-run` | Prints what uninstall would remove, and removes nothing. |
| `--purge` | Also removes the record of setup, and each folder that PDD Kit installed and marked in `~/.pdd-kit/tools`. It keeps unmarked folders. You type `purge` to confirm, unless you use `--yes`. |
| `--yes`, `-y` | Removes without asking. Uninstall needs it if there is no terminal to ask in. |

> [!CAUTION]
> `--purge` removes each marked folder whole, with any file that you put in it. Move your files out first.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Node.js is missing or too old. | Install Node.js 24.20 or later. Check it with `node --version`, then run the installer again. |
| The installer cannot download the release or clone the repository. | Sign in with `gh auth login`. Then [install with your GitHub sign-in](#install-with-your-github-sign-in). |
| The installer warns that `ast_grep` is unavailable. | Install [Rust](https://rustup.rs) and a C compiler, then run the installer again. |
| `~/.pdd-kit` is a link, or not a folder. | Make `~/.pdd-kit` a folder, or move it away. Then run the installer again. |
| `pdd-kit: command not found` | Add `~/.local/bin` to your `PATH` with the line that the installer printed. Then open a new terminal. On Windows, open a new terminal. |
| A setup row says `not found: no … in an absolute PATH folder`. | Put the agent's command in a folder that your `PATH` names by its full path. Setup skips relative entries such as `.`. Then run `pdd-kit setup` again. |
| A setup row says that the agent has a `pdd-kit` integration from another source. | Remove it with the command in the row. Then run `pdd-kit setup` again. |
| An MCP integration reports that `pdd-kit` is not on `PATH`. | Start the agent from a shell where `pdd-kit --version` works. |

## Next steps

- To check each part of the install, see [Verify your install](../reference/verifying-your-install.md).
- To try PDD Kit, ask your agent for a proof in your own words. See [Try it](../../README.md#try-it) in the README.
