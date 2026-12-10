# Install PDD Kit

This guide is for developers who use a coding agent. After you follow it, PDD Kit works in each of your agents, and you can update or remove it. To check an install, see [Verify your install](../reference/verifying-your-install.md).

## What you install

PDD Kit has two parts on your machine:

- **The [`pdd-kit` command](../reference/glossary.md#pdd-kit-command).** The skills run it to install and run the [proof tools](../reference/glossary.md#proof-tool). PDD Kit downloads each proof tool the first time a request needs it.
- **One [integration](../reference/glossary.md#integration) for each agent.** This is the plugin, extension, package or power that the agent loads. It gives the agent these parts:
  - The PDD Kit [skills](../reference/glossary.md#skill): instructions that the agent follows to plan and prove code.
  - [`ast_grep`](../reference/glossary.md#ast_grep): a tool that searches code by its structure, not only by its text.
  - [`pldb`](../reference/glossary.md#pldb): an [MCP server](../reference/glossary.md#mcp-server) that searches research papers on programming languages.

The installer installs the command, then runs `pdd-kit setup`. [Setup](../reference/glossary.md#setup) adds the integration to each agent that it finds.

## Before you begin

You need the following:

- macOS, Linux or Windows, on an x64 or arm64 processor. Each release has a build for these machines, with the native module built in, so you need no compiler.
- [Node.js](https://nodejs.org) 24.20 or later, with `npm` on your `PATH`. To check, run `node --version` and `npm --version`.
- One or more supported agents: Atomic, Pi, Claude Code, Codex, Copilot CLI, Droid, Gemini CLI, Kiro CLI, OpenCode or Amp.
- To prove Rust code on Linux: glibc 2.38 or later, for example Ubuntu 24.04 or later, or Debian 13 or later. This is a requirement of Verus, the Rust proof tool. Its Z3 solver does not run on Ubuntu 22.04 or Debian 12.
- On Linux with musl, the C library of Alpine Linux, PDD Kit runs, and so do the TLA+ tools and `lsc`, LemmaScript's translator. The proof tools for Rust, C and C#, and Lean, which proves TypeScript, have no builds for musl. Their installs stop before they download anything, and name the platforms that each tool supports.
- Optional: the [GitHub CLI](https://cli.github.com) 2.52 or later. The installer verifies the build provenance with it: a signed record that this repository's release workflow built the release, at the release's own tag. Signed in with `gh auth login`, the installer also downloads with your sign-in. Without a sign-in, it verifies with the attestation bundle that the release ships. Without the GitHub CLI, or with an older one, the installer checks only the SHA-256. It says so when it downloads and again at the end, with the commands that check the provenance yourself.

## Run the installer

On macOS or Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run this command in PowerShell. You do not need administrator rights:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

By default, setup adds PDD Kit to each supported agent that it finds. To choose agents, see [Choose options](#choose-options).

The end of the output is similar to this example, for Claude Code on macOS. A `not found` row is for an agent that you do not have:

```text
Agent        Result                                           Check
Atomic       not found: no atomic in an absolute PATH folder
Claude Code  installed                                        claude plugin details pdd-kit@pdd-kit
…

What's left:
  Claude Code: Restart Claude Code.

ast_grep: PDD Kit's native module loads.

PDD Kit is installed in /Users/you/.pdd-kit/app; the pdd-kit command is /Users/you/.local/bin/pdd-kit.
To remove PDD Kit, run: pdd-kit uninstall
```

Do the steps in the `What's left` list. Usually, you restart each agent. Then run the check command from your agent's row. For Claude Code, `claude plugin details pdd-kit@pdd-kit` lists the PDD Kit skills. For more checks, see [Verify your install](../reference/verifying-your-install.md). To ask for a first proof, see [Try it](../../README.md#try-it).

### Choose options

The installer takes these options:

| macOS and Linux | Windows | What it does |
| --- | --- | --- |
| `--version TAG` | `-Version TAG` | Installs release `TAG`, such as `v0.2.0`, in place of the latest stable release. Use it to install a prerelease. |
| `--prerelease` | `-Prerelease` | Installs the newest release, also if it is a prerelease. Do not use it with `--version`. |
| `--minimal` | `-Minimal` | Installs PDD Kit, but adds it to no agent. Run `pdd-kit setup` later. Do not use it with `--agents`. |
| `--agents LIST` | `-Agents LIST` | Adds PDD Kit only to the agents in `LIST`: one name, or names separated by commas. The names are `atomic`, `pi`, `claude`, `codex`, `copilot`, `droid`, `gemini`, `kiro`, `opencode`, `amp`. |
| `--dry-run` | `-DryRun` | Prints what the installer would change, and changes nothing. To preview the changes of setup after an install, run `pdd-kit setup --dry-run`. |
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

On Windows, run `scripts\install.cmd` in the checkout. The installer never updates a checkout. To update, run `git pull`, then the installer again. It installs the dependencies and builds the native module when needed. That build needs Rust and a C compiler, as [Contributing](../../CONTRIBUTING.md#prepare-a-checkout) says. To work on PDD Kit itself, see [Contributing](../../CONTRIBUTING.md).

### What the installer changes

The installer does these steps:

1. It finds the latest stable release, or the release that you name. If there is no stable release, or you use `--prerelease`, it finds the newest release. It tells you when that release is a prerelease.
1. It downloads `SHA256SUMS` and the build for your machine, and checks the SHA-256 of the build. The build is the one for the processor that your Node.js runs on, because the native module loads into Node.js.
1. If the GitHub CLI is installed, it verifies build provenance with `gh attestation verify`, through GitHub or the release's attestation bundle. Otherwise, it warns, and repeats the warning at the end.
1. It unpacks the build next to `~/.pdd-kit/app`, installs the dependencies and checks that the native module loads. The build includes this compiled part of PDD Kit, which `ast_grep` needs.
1. It records each file that it installs. A later update or uninstall removes only those files.
1. It replaces `~/.pdd-kit/app`. If an earlier step fails, your earlier install stays.
1. It writes the `pdd-kit` command to `~/.local/bin`. On Windows, it uses `%LOCALAPPDATA%\pdd-kit\bin` and adds it to your user `PATH`.
1. It runs `pdd-kit setup`, unless you used `--minimal`.

If `~/.local/bin` is not on your `PATH`, the installer prints the line to add to your shell's startup file.

<details>
<summary>When the installer stops</summary>

The installer stops, and installs nothing, in these cases:

- `~/.pdd-kit/app` or the `pdd-kit` command exists, and the installer did not create it. The installer tells you what to move.
- `~/.pdd-kit` is a link, not a folder.
- A download fails, or a build does not match its SHA-256 or its provenance.
- No release is built for your machine, such as FreeBSD, or the release has no build for your machine. The installer names the machines that have a build. To build PDD Kit from source, see [Contributing](../../CONTRIBUTING.md).
- The native module of the release does not load on your machine. The installer shows the load error. See [Troubleshooting](#troubleshooting).

</details>

## What setup does for each agent

Setup finds each agent's command in an absolute `PATH` folder. Then it installs PDD Kit with the agent's own commands.

In the following table, [`PDD_KIT_DIR`](../reference/glossary.md#pdd_kit_dir) is `~/.pdd-kit/app`, or your checkout. A marketplace is a list of plugins that an agent can install, and a power is the Kiro CLI name for a plugin:

| Agent | What setup does | To load PDD Kit | Guide |
| --- | --- | --- | --- |
| **Atomic** | Runs `atomic install PDD_KIT_DIR/apps/atomic-extension`. | Start a new Atomic session. | [README](../../apps/atomic-extension/README.md) |
| **Pi** | Runs `pi install PDD_KIT_DIR/apps/pi-extension`. | Start a new Pi session. | [README](../../apps/pi-extension/README.md) |
| **Claude Code** | Adds `PDD_KIT_DIR` as the `pdd-kit` plugin marketplace. Installs the `pdd-kit` plugin for your user. | Restart Claude Code. | [README](../../apps/claude-code-plugin/README.md) |
| **Codex** | Adds the `pdd-kit` marketplace and plugin. Adds the `pdd-kit` MCP server, which serves `ast_grep`. | Restart Codex. | [README](../../apps/codex/README.md) |
| **Copilot CLI** | Adds the `pdd-kit` marketplace and installs the `pdd-kit` plugin. | Restart Copilot CLI. | [README](../../apps/copilot/README.md) |
| **Droid** | Adds `PDD_KIT_DIR` as a marketplace. Installs the `pdd-kit` plugin for your user. | Restart Droid. | [README](../../apps/droid-plugin/README.md) |
| **Gemini CLI** | Links the extension with `gemini extensions link --consent`. | Restart Gemini CLI. | [README](../../apps/gemini/README.md) |
| **Kiro CLI** | On macOS and Linux, installs the power with `kiro-cli powers install`. On Windows, setup skips Kiro CLI. | Start a new Kiro CLI chat. | [README](../../apps/kiro-cli/README.md) |
| **OpenCode** | Adds the plugin's `file://` URL to the `plugin` list in `~/.config/opencode/opencode.json`. | Restart OpenCode. | [README](../../apps/opencode-plugin/README.md) |
| **Amp** | Links the plugin into `~/.config/amp/plugins/pdd-kit`. Adds the `pldb` MCP server, unless Amp already has a server with that name. | Run **thread: reload configuration**, or restart Amp. | [README](../../apps/amp-plugin/README.md) |

<details>
<summary>Notes for each agent</summary>

- **All agents.** Setup never replaces a `pdd-kit` plugin, extension, power or server from another source. The agent's row tells you how to remove it.
- **Codex.** Codex starts plugin servers in the plugin's cache folder. So setup adds `pdd-kit` as a Codex server, which searches the folder where you run Codex. Setup gives the server the full path of the installed command. On macOS and Linux, the command is:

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
- Setup stopped partway, for example because you closed the terminal. The next run finishes what it started.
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

Uninstall first lists what it removes, with sizes, and what it keeps. Then you type `yes` to confirm. After the uninstall, restart your agents.

If uninstall stops partway, for example because you closed the terminal, run `pdd-kit uninstall` again. If it stopped after it removed the `pdd-kit` command, run the installer again, then `pdd-kit uninstall`.

Uninstall removes these items:

- Each agent's integration that points to this copy of PDD Kit, also one that you added by hand.
- The `pdd-kit` command.
- The files that the installer recorded in `~/.pdd-kit/app`, if they did not change, and then the empty folders.
- On Windows, the folder that the installer added to your user `PATH`.

On macOS and Linux, remove the `PATH` line from your shell's startup file yourself, if you added one.

<details>
<summary>What uninstall keeps</summary>

Uninstall keeps these items. It names each file and integration that it keeps:

- The proof tools in `~/.pdd-kit/tools`, so a later install does not download them again.
- Files that the installer did not put in `~/.pdd-kit/app`, or that changed.
- A checkout that you installed from, or a copy that an older installer made without a file record.
- Plugins, extensions, servers and settings from other sources.
- Kiro CLI's power and Amp's `pldb` server, if uninstall cannot first update `~/.pdd-kit/setup.json`. This happens when the file changed while uninstall asked, or when `~/.pdd-kit` is a link. Uninstall says which, and stops before it removes the `pdd-kit` command. Run it again. If `~/.pdd-kit` is a link, make it a folder first.
- Your [plans](../reference/glossary.md#plan), which stay in your projects.

Uninstall also leaves any `~/.pdd-kit/app.old-…` folder from an earlier update. To remove everything, delete the `~/.pdd-kit` folder after the uninstall. This also deletes the items that uninstall kept, such as changed files and `app.old-…` copies. Look at them first, and copy what you need to another folder.

On macOS or Linux, run `rm -rf ~/.pdd-kit`. On Windows, the folder is `%USERPROFILE%\.pdd-kit`. In PowerShell, run `Remove-Item -Recurse -Force "$HOME\.pdd-kit"`.

</details>

Uninstall takes these options:

| Option | What it does |
| --- | --- |
| `--dry-run` | Prints what uninstall would remove, and removes nothing. You can use it with `--purge`. |
| `--purge` | Also removes `~/.pdd-kit/setup.json`, where setup records what it added to each agent. It also removes each tool version folder in `~/.pdd-kit/tools` with a `.pdd-kit-tool.json` mark that matches its tool and version. PDD Kit writes this mark when it installs a tool. Uninstall keeps every other folder. You type `purge` in place of `yes` to confirm, unless you use `--yes`. |
| `--yes`, `-y` | Removes without asking. Uninstall needs it if there is no terminal to ask in. |

> [!CAUTION]
> `--purge` removes each marked folder whole, with any file that you put in it. Move your files out first.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Node.js is missing or too old. | Install Node.js 24.20 or later. Check it with `node --version`, then run the installer again. |
| The installer cannot look up or download the release. | Sign in with `gh auth login`. Then [install with your GitHub sign-in](#install-with-your-github-sign-in). |
| The installer or setup says `PDD Kit can't load its native module for PLATFORM`. | The `Load errors` line gives the error codes of the native module of the release, which does not load. Run the installer again, with the same options as before. If the error stays, [open an issue](https://github.com/githubnext/pdd-kit/issues) with the error and the output of `pdd-kit setup --dry-run`. Remove any private path or secret from them first. To confirm a fix, see [Check the `ast_grep` native module](../reference/verifying-your-install.md#check-the-ast_grep-native-module). |
| The installer says `No release of PDD Kit is built for this machine`, or that a release `has no build for this machine`. | No release has a build for your machine. To build PDD Kit from source, see [Contributing](../../CONTRIBUTING.md). That build needs Rust and a C compiler. |
| A checkout install warns that `ast_grep` is unavailable. | The native module of the checkout did not build. Install Rust and a C compiler, as [Contributing](../../CONTRIBUTING.md#prepare-a-checkout) says. Then run the installer again. |
| `~/.pdd-kit` is a link, or not a folder. | Make `~/.pdd-kit` a folder, or move it away. Then run the installer again. |
| `pdd-kit: command not found` | Add `~/.local/bin` to your `PATH` with the line that the installer printed. Then open a new terminal. On Windows, open a new terminal. |
| A setup row says `not found: no … in an absolute PATH folder` for an agent that you use. | Put the agent's command in a folder that your `PATH` names by its full path. Setup skips relative entries such as `.`. Then run `pdd-kit setup` again. |
| A setup row says that the agent has a `pdd-kit` integration from another source. | Remove it with the command in the row. Then run `pdd-kit setup` again. |
| An MCP integration reports that `pdd-kit` is not on `PATH`. | Start the agent from a shell where `pdd-kit --version` works. |

## Next steps

- To check each part of the install, see [Verify your install](../reference/verifying-your-install.md).
- To try PDD Kit, ask your agent for a proof in your own words. See [Try it](../../README.md#try-it) in the README.
