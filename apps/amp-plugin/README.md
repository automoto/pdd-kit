# PDD Kit for Amp

The `pdd-kit` plugin adds PDD Kit's skills and tools to the Amp CLI. This guide shows you how to install the plugin, check it, and use it.

## What you get

- **`ast_grep`.** A plugin tool for structural code search in the proof languages (Verus, Lean, F\*, TLA+, Dafny) and in common programming languages. It searches the workspace that you have open in Amp.
- **The PDD Kit skills.** Amp lists them as `pdd-kit:pdd-kit-manual`, `pdd-kit:pdd-plan`, and so on. The plugin registers them from its own `skills/` folder.
- **`pldb`.** A read-only MCP server that searches programming-language research papers. A plugin cannot add MCP servers, so `pldb` goes into Amp's settings with `amp mcp add`.

## Requirements

- The Amp CLI.
- PDD Kit, installed with the [installer](../../README.md#install). The installer puts the `pdd-kit` command, and a copy of PDD Kit with its dependencies and native module, in `~/.pdd-kit/app`. The plugin loads the PDD Kit core and the native module from that folder.
- In your own checkout instead, run `npm install`, then build the native module with `npm run build:native`. The build needs Rust and a C compiler.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `amp` is on your `PATH`, setup links the plugin into Amp. It adds `pldb` only when Amp's settings have no server named `pldb`.
2. In Amp, run **thread: reload configuration**, or restart Amp.

If you install Amp later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

1. Link the plugin folder into Amp's plugins folder:

   ```sh
   mkdir -p ~/.config/amp/plugins
   ln -s PDD_KIT_DIR/apps/amp-plugin/.plugin-root ~/.config/amp/plugins/pdd-kit
   ```

   Replace `PDD_KIT_DIR` with the absolute path of PDD Kit's folder or of your checkout, such as `/home/you/.pdd-kit/app`.
   - If you set `XDG_CONFIG_HOME`, use `$XDG_CONFIG_HOME/amp/plugins` instead of `~/.config/amp/plugins`.
   - On Windows, create a directory junction at `%USERPROFILE%\.config\amp\plugins\pdd-kit` instead.

2. Add the `pldb` MCP server:

   ```sh
   amp mcp add pldb https://pldb.kirancodes.me/mcp
   ```

3. In a running Amp session, run **thread: reload configuration** from the command palette, or restart Amp.

</details>

## Check that it works

List the plugins:

```sh
amp plugins list
```

The list shows `pdd-kit` with the tool `ast_grep`. Amp lists plugins only when you are signed in.

## Try it

Start Amp in your project, and ask for a structural search:

> Use ast_grep to list every function in src/.

Then ask for a proof, for example: "Prove that src/cache.rs::insert keeps the capacity bound." Replace the path and the property with your own.

## Update

The link points at PDD Kit's folder. To update, run the PDD Kit installer again. In a checkout, run `git pull`, then run the installer from the checkout. Then, in Amp, run **thread: reload configuration**, or restart Amp.

## Uninstall

`pdd-kit uninstall` removes PDD Kit and the link. It also removes `pldb` when setup added it.

To remove PDD Kit from Amp only, remove the link. This command removes the link, not the checkout:

```sh
rm ~/.config/amp/plugins/pdd-kit
```

If you added `pldb` only for PDD Kit, remove it too:

```sh
amp mcp remove pldb
```

## How it works

These notes are for contributors who change the plugin.

<details>
<summary>How the files fit together</summary>

- **`.plugin-root/`** is the folder that Amp loads. It is hidden so that tools that collect skills from `skills/` folders, such as `gh skill install`, find each skill once, in `apps/skills/core`.
- **`.plugin-root/index.ts`** is the plugin's entry. It registers `ast_grep` with the core's description and parameters, and registers each skill in `.plugin-root/skills/`.
- **`.plugin-root/skills/`** holds a copy of `apps/skills/core`. Amp registers a plugin's skills only from inside the plugin's folder (or its cache folder). Do not edit the copy. After you change a skill, run `npm run sync:skill-copies` from the repository root.
- **`package.json` and `test/`** are for development. Amp does not load them.

</details>
