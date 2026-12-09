# PDD Kit for Gemini CLI

The `pdd-kit` extension adds PDD Kit's skills and tools to Gemini CLI. This guide shows you how to install the extension, check it, and use it.

## What you get

- **The PDD Kit skills.** Ask Gemini to verify, plan, or prove code. Gemini loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`ast_grep`.** Structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. The `pdd-kit` MCP server (`pdd-kit mcp`) serves it.
- **`pldb`.** A read-only MCP server that searches programming-language research papers.
- **`GEMINI.md`.** A short context file that sends verification requests to the `pdd-kit-manual` skill.

## Requirements

- Gemini CLI.
- Node.js 24.20 or later on your `PATH`, in a folder named by its absolute path. The extension starts `pdd-kit mcp` through a Node.js launcher, which takes Node.js only from such a folder.
- PDD Kit, installed with the [installer](../../README.md#install). For where it puts the `pdd-kit` command, see [What the installer changes](../../docs/getting-started/installation.md#what-the-installer-changes).
- A `pdd-kit` that serves MCP. To check, run this command:

  ```sh
  pdd-kit help mcp
  ```

  The command prints the help of `pdd-kit mcp`. If it reports that `pdd-kit` has no command `mcp`, run the installer again.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `gemini` is on your `PATH`, setup links the extension.
2. Restart Gemini CLI.

If you install Gemini CLI later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Go to the extension folder:

   ```sh
   cd PDD_KIT_DIR/apps/gemini/.plugin-root
   ```

   Replace `PDD_KIT_DIR` with the folder of your PDD Kit checkout, for example `~/.pdd-kit/app`.

2. Link the extension:

   ```sh
   gemini extensions link . --consent
   ```

   `--consent` accepts Gemini CLI's notice about third-party extensions. Gemini CLI records the folder that you run the command in as trusted, so run it in the extension folder.

</details>

## Check that it works

1. List the extensions:

   ```sh
   gemini extensions list
   ```

   The entry for `pdd-kit` lists the `pdd-kit` and `pldb` MCP servers and the PDD Kit skills.

2. In your project, list the MCP servers:

   ```sh
   gemini mcp list
   ```

   `pdd-kit` and `pldb` show as connected. Gemini CLI starts extension servers only in a folder that you trust, so trust your project folder when Gemini CLI asks.

## Try it

Start Gemini CLI in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. Gemini loads the `pdd-kit-manual` skill. To try `ast_grep` alone, ask: "Use ast_grep to list every function in src/."

## Update

A linked extension reads the extension folder directly. Run the PDD Kit installer again, and the extension updates at your next session. In a checkout, run `git pull`, then run the installer from the checkout.

## Uninstall

`pdd-kit uninstall` removes PDD Kit, and the extension with it.

To remove only the extension, run this command:

```sh
gemini extensions uninstall pdd-kit
```

## Fix common problems

| Problem | Fix |
| --- | --- |
| `pdd-kit` shows as disconnected in `gemini mcp list`. | Run `pdd-kit help mcp` to check the command. Then check that your project folder is trusted. |
| `gemini extensions link` refuses, because the extension is already installed. | Run `gemini extensions uninstall pdd-kit`, then link the extension again. You need this after you move the checkout. |
| On Windows, a project folder holds a `node.exe`. | npm's `gemini.cmd` runs the `node.exe` in the current folder before Gemini CLI starts, outside PDD Kit. Start Gemini CLI only in folders that you trust. |

## How it works

These notes are for contributors who change the extension.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the extension folder. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in `apps/skills/core`.
- **`.plugin-root/gemini-extension.json`** names the extension, its context file, and its MCP servers.
- **`.plugin-root/scripts/pdd-kit-mcp.mjs`** is the launcher that finds and starts `pdd-kit mcp`. It runs a `pdd-kit` from an absolute `PATH` folder only, never one that a relative entry such as `.` names. It is a copy of `apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp.mjs`.
- **`.plugin-root/scripts/pdd-kit-mcp`** (for `sh`) and **`pdd-kit-mcp.cmd`** (for Windows) start the launcher. They take Node.js from the first absolute folder on your `PATH` that has it, and skip relative entries such as `.`. On Windows, they also skip entries in quotes. They are copies of the scripts in `apps/claude-code-plugin/.plugin-root/scripts/`.
- **Why an absolute path.** `gemini-extension.json` names `scripts/pdd-kit-mcp` by its absolute path, never a bare `node`. Gemini CLI starts the server in your project folder. On Windows, its command search looks in the current folder first, so a bare `node` could run a program that the project ships.
- **`.plugin-root/GEMINI.md`** is the context file. Keep it short, because Gemini CLI loads it into every session.
- **`.plugin-root/skills/`** holds a copy of `apps/skills/core`. Do not edit the copies in this folder. `npm run sync:skill-copies`, run from the repository root, keeps the skills and the scripts equal to their sources.

</details>
