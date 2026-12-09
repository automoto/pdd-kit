# PDD Kit for OpenCode

The OpenCode plugin `@githubnext/pdd-kit-opencode` adds PDD Kit's skills and tools to OpenCode. It works with OpenCode 1 (the `opencode-ai` package) and OpenCode 2 (the `@opencode/cli` package). This guide shows you how to install the plugin, check it, and use it.

## What you get

- **`ast_grep`.** A native tool for structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. It searches the folder where you run OpenCode.
- **The PDD Kit skills.** Ask OpenCode to verify, plan, or prove code. OpenCode loads `pdd-kit-manual`, `pdd-plan`, `pdd-prove`, and the skill for the proof backend.
- **`pldb`.** A read-only MCP server that searches programming-language research papers. The plugin adds it unless your config already has a server named `pldb`.
- **PDD Kit's session environment in the shell.** The plugin puts this checkout's `pdd-kit` ahead on the `PATH` of every shell command that OpenCode runs. When the pinned Verus is installed, it puts that folder ahead too. The skills run `pdd-kit tool …` commands and the proof tools.

## Requirements

- OpenCode 1 or OpenCode 2.
- PDD Kit, installed with the [installer](../../README.md#install). The installer puts a copy of PDD Kit in `~/.pdd-kit/app`, with its dependencies and the native module that `ast_grep` uses. The plugin loads the PDD Kit core and the native module from that folder.
- In your own checkout instead, run `npm install`. Then build the native module with `npm run build:native`. The build needs Rust and a C compiler, as [Build it from source](../../packages/natives/README.md#build-it-from-source) describes.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `opencode` is on your `PATH`, setup adds the plugin to the `plugin` list in `~/.config/opencode/opencode.json`.
2. Restart OpenCode.

Setup keeps your config's other keys and entries. It does not edit an `opencode.jsonc`. If you install OpenCode later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

OpenCode loads the plugin from the folder itself, through a `file://` URL in the `plugin` list of your global config. In these steps, replace `PDD_KIT_DIR` with the absolute path of your PDD Kit checkout, for example `/home/you/.pdd-kit/app`.

- **OpenCode 1.** Run this command:

  ```sh
  opencode plugin "file://PDD_KIT_DIR/apps/opencode-plugin" -g
  ```

- **OpenCode 2.** `opencode plugin add` accepts only npm and Git packages. So add the entry to `~/.config/opencode/opencode.json` yourself, and keep the other keys and entries of your config:

  ```json
  {
    "$schema": "https://opencode.ai/config.json",
    "plugin": ["file://PDD_KIT_DIR/apps/opencode-plugin"]
  }
  ```

  On Windows, the URL has the form `file:///C:/path/to/pdd-kit/apps/opencode-plugin`.

The URL names the folder, not a file. OpenCode 1 loads the package's `main` (`index.ts`), and OpenCode 2 loads its `exports["."]` (`server.ts`).

</details>

## Check that it works

Start OpenCode in your project, and ask: "Use ast_grep to list every function in src/."

With OpenCode 2, you can also list the skills without a model. This command starts OpenCode's background service when it is not running:

```sh
opencode api GET /api/skill
```

After the background service loads the plugin, the list includes `pdd-kit-manual`, `pdd-plan`, and the other PDD Kit skills. If the first call after the service starts returns an empty list, run the command again a few seconds later. If you started the service only for this check, stop it with `opencode service stop`.

## Try it

Start OpenCode in your project, and ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. OpenCode loads the `pdd-kit-manual` skill.

## Update

The plugin reads PDD Kit's folder directly. Run the PDD Kit installer again, and the plugin updates at your next session. In a checkout, run `git pull`, then run the installer from the checkout.

## Uninstall

`pdd-kit uninstall` removes PDD Kit, and the plugin's entry with it.

To remove only the plugin, remove the `file://…/apps/opencode-plugin` entry from the `plugin` list in `~/.config/opencode/opencode.json`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| `pldb` does not come from this plugin. | Your config already has a server named `pldb`, so the plugin keeps it. Remove that entry to use the plugin's server. |

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`index.ts`** is the OpenCode 1 plugin. It has a `tool` entry for `ast_grep` and a `shell.env` hook for the session environment. Its `config` hook adds the skills folder (`skills.paths`) and `pldb`.
- **`server.ts`** is the OpenCode 2 plugin. It has the same parts, through the `tool`, `skill`, and `mcp` transforms and the shell's `create.before` hook.
- **`shared.ts`** finds the skills and reads their frontmatter. It also converts the core's `ast_grep` parameters to the zod shape that OpenCode 1's `tool()` takes. So the parameters are written once, in `packages/core`.

</details>
