# PDD Kit for Pi

This Pi package adds PDD Kit's skills and tools to [Pi](https://pi.dev). The [Atomic package](../atomic-extension/README.md) mirrors it. This guide shows you how to install the package, check it, and use it.

## What you get

- **The `ast_grep` tool.** Structural code search by syntax tree in 62 languages, including Verus, Lean, F\*/Pulse, TLA+ and Dafny. The tool row shows the pattern and the number of matches.
- **The PDD Kit skills.** `pdd-kit-manual` routes a request such as "prove that `insert` keeps the capacity bound". `pdd-setup`, `pdd-plan`, `pdd-prove` and `pdd-ship` do the work. The backend skills (`verus`, `lemmascript-typescript`, `tla` and others) hold each language's idioms.
- **The `pdd-kit` command in the session's shell.** The package puts `pdd-kit` first on the shell's `PATH`, and the pinned Verus when PDD Kit has installed it. So the skills' commands use this PDD Kit.
- **The `pldb` MCP server.** A read-only search of programming-language research papers, in every session.

## Requirements

- Pi 1.8.0 or later.
- Node.js 24.20 or later.
- A PDD Kit checkout with its dependencies installed. The [PDD Kit installer](../../README.md#install) makes one in `~/.pdd-kit/app`. In your own checkout, run `npm install` first.

## Install

1. Run the [PDD Kit installer](../../README.md#install). When `pi` is on your `PATH`, setup installs this package.
2. Start a new Pi session.

If you install Pi later, run `pdd-kit setup`.

<details>
<summary>Install by hand</summary>

Run this command:

```bash
pi install PDD_KIT_DIR/apps/pi-extension
```

Replace `PDD_KIT_DIR` with the folder of your PDD Kit checkout, for example `~/.pdd-kit/app`. Pi loads the package from that folder without a copy, and needs no build step.

</details>

## Check that it works

1. Run `pi list`. The list includes `PDD_KIT_DIR/apps/pi-extension`.
2. Start `pi` in a project, and run `!pdd-kit help`. The command prints its usage.
3. Type `/skill:pdd-`. The completion lists the PDD Kit skills.
4. Run `/mcp`. The list includes `pldb`.

## Try it

In a Pi session in your project, ask for a proof:

> Prove that src/cache.rs::insert keeps the capacity bound.

Replace the path and the property with your own. To run a skill by name, type `/skill:NAME`, for example `/skill:pdd-kit-manual`.

## Update

Pi reads the package from PDD Kit's folder, so an update of that folder updates the package. Run the PDD Kit installer again. In a checkout, run `git pull`, then run the installer from the checkout. In a session that was already open, run `/reload`.

## Uninstall

`pdd-kit uninstall` removes PDD Kit, and the package with it.

To remove only the package, run this command:

```bash
pi remove PDD_KIT_DIR/apps/pi-extension
```

When the package is not installed, `pi remove` exits with status 1 and prints `No matching package found`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| `!pdd-kit help` reports that the command is not found. | The package puts `pdd-kit` on the shell's `PATH` when a session starts. Start a new session. |
| A PDD Kit skill comes from somewhere else. | When `~/.agents/skills/<name>/SKILL.md` exists, this package does not offer its own skill with that name, so Pi loads that copy. Remove the other copy to use this package's skill. |
| `/mcp` does not list `pldb`. | Pi connects MCP servers from version 1.8.0. Update Pi to 1.8.0 or later. |

## How it works

These notes are for contributors who change the package.

<details>
<summary>How the files fit together</summary>

- **`package.json`** declares the extension (`index.ts`) in its `pi` field.
- **`index.ts`** registers the `ast_grep` tool and the `pldb` MCP server. It offers the skills from `apps/skills/core`, and skips any skill that is already in `~/.agents/skills/`. When a session starts, it puts PDD Kit's session environment on the shell's `PATH`.

</details>
