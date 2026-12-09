# PDD Kit for Kiro CLI

The `pdd-kit` power adds PDD Kit's skills and tools to Kiro CLI. This guide shows you how to install the power, check it, and use it.

## What you get

- **The PDD Kit skills.** Ask Kiro to verify, plan, or prove code. Kiro loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`ast_grep`.** Structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. The `pdd-kit` MCP server (`pdd-kit mcp`) serves it.
- **`pldb`.** A read-only MCP server that searches programming-language research papers.

The power uses the [Agent Plugins](https://agent-plugins.org) format. Kiro activates it when a conversation uses a keyword from `plugin.json`, such as "prove", "verify", "spec", "invariant", "Verus", or "LemmaScript".

## Requirements

- Kiro CLI. Setup installs the power on macOS and Linux only.
- Node.js 24.20 or later on your `PATH`, in a folder named by its absolute path. The power starts `pdd-kit mcp` through a Node.js launcher, which takes Node.js only from such a folder.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes).
- A `pdd-kit` that serves MCP. To check, run this command:

  ```sh
  pdd-kit help mcp
  ```

  The command prints the help of `pdd-kit mcp`. If it reports that `pdd-kit` has no command `mcp`, run the installer again.

## Install

1. Run the [PDD Kit installer](../../README.md#install). On macOS and Linux, when `kiro-cli` is on your `PATH`, setup installs the power.
2. Start a new Kiro CLI chat.

If you install Kiro CLI later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

Run this command:

```sh
kiro-cli powers install PDD_KIT_DIR/apps/kiro-cli/.plugin-root
```

Replace `PDD_KIT_DIR` with the folder of your PDD Kit checkout, for example `~/.pdd-kit/app`.

</details>

## Check that it works

Start `kiro-cli chat` and run `/powers`. The list shows `pdd-kit`.

## Try it

In a Kiro chat, ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Kiro activates the power and loads the `pdd-kit-manual` skill. Give `ast_grep` absolute paths, as [Fix common problems](#fix-common-problems) explains.

## Update

Kiro keeps its own copy of the power. Setup installs the power again each time it runs. So to update, run the PDD Kit installer again. In a checkout, run `git pull`, then run the installer from the checkout.

To update the power by hand, install it again:

```sh
kiro-cli powers install PDD_KIT_DIR/apps/kiro-cli/.plugin-root
```

When the power was already installed, the command reports `Updated power "pdd-kit"`.

## Uninstall

`pdd-kit uninstall` removes PDD Kit, and the power that setup installed.

To remove only the power, run this command:

```sh
kiro-cli powers uninstall pdd-kit
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| `ast_grep` cannot find a file that you named with a relative path. | Give `ast_grep` absolute paths, such as `/home/you/project/src`. Kiro starts a power's MCP servers in the power's folder, and its MCP client names no project folder. The power's overview, `.plugin-root/dev.kiro/INSTRUCTIONS.md`, tells the agent this. |

## How it works

These notes are for contributors who change the power.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the power's folder. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in `apps/skills/core`.
- **`.plugin-root/plugin.json`** names the power, and lists the keywords that activate it.
- **`.plugin-root/mcp.json`** declares the `pdd-kit` and `pldb` MCP servers. Kiro adds a prefix to their names when it installs the power.
- **`.plugin-root/scripts/pdd-kit-mcp.mjs`** is the launcher that finds and starts `pdd-kit mcp`. It runs a `pdd-kit` from an absolute `PATH` folder only, never one that a relative entry such as `.` names. It is a copy of `apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp.mjs`.
- **`.plugin-root/scripts/pdd-kit-mcp`** (for `sh`) and **`pdd-kit-mcp.cmd`** start the launcher. `mcp.json` names `./scripts/pdd-kit-mcp`, which Kiro resolves in the power's folder, never a bare `node`. The scripts take Node.js from the first absolute folder on your `PATH` that has it, and skip relative entries such as `.`. They are copies of the scripts in `apps/claude-code-plugin/.plugin-root/scripts/`.
- **`.plugin-root/dev.kiro/INSTRUCTIONS.md`** is the power's overview. Kiro gives it to the agent when the power activates.
- **`.plugin-root/skills/`** holds a copy of `apps/skills/core`. Do not edit the copies in this folder. `npm run sync:skill-copies`, run from the repository root, keeps the skills and the scripts equal to their sources.

</details>
