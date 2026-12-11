# Troubleshooting

This guide is for developers who hit an error while installing or setting up PDD Kit. Find the message your terminal printed and follow the matching fix. To check each part of an install step by step, see [Verify your install](../reference/verifying-your-install.md).

## Installer and setup problems

The following table matches each common installer or `pdd-kit setup` message to its fix:

| The output says | Fix |
| --- | --- |
| Node.js is missing or too old. | Install Node.js 24.20 or later. Check it with `node --version`, then run the installer again. |
| The installer cannot look up or download the release. | Sign in with `gh auth login`. Then [install with your GitHub sign-in](installation.md#install-with-your-github-sign-in). |
| `PDD Kit can't load its native module for PLATFORM` | The `Load errors` line gives the error codes of the release's [native module](../reference/glossary.md#native-module), which does not load. Run the installer again with the same options as before. If the error stays, [open an issue](https://github.com/githubnext/pdd-kit/issues) with the error and the output of `pdd-kit setup --dry-run`. Remove any private path or secret first. To confirm a fix, see [Check the `ast_grep` native module](../reference/verifying-your-install.md#check-the-ast_grep-native-module) and [Structural source search](../../packages/core/docs/ast-grep.md). |
| `No release of PDD Kit is built for this machine`, or a release `has no build for this machine` | No release has a build for your machine. To build PDD Kit from source, see [Contributing](../../CONTRIBUTING.md). That build needs Rust and a C compiler. |
| A checkout install warns that `ast_grep` is unavailable. | The native module of the checkout did not build. Install Rust and a C compiler, as [Prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout) describes. Then run the installer again. |
| `~/.pdd-kit` is a link, or not a folder. | Make `~/.pdd-kit` a folder, or move it away. Then run the installer again. |
| `… is not on PATH, and agents need pdd-kit there`, or `pdd-kit: command not found` | Add `~/.local/bin` to your `PATH` with the command that the installer prints, then open a new terminal. On Windows, open a new terminal. |
| `not found: no … in an absolute PATH folder` for an agent you use | Install the agent, or put its command in a folder that your `PATH` names by its full path. Setup skips relative entries such as `.`. Then run `pdd-kit setup` again. |
| A setup row says the agent has a `pdd-kit` integration from another source. | Remove that integration with the command in the row. Then run `pdd-kit setup` again. |
| `failed:` and a reason, in an agent's row | Fix what the reason says, then run `pdd-kit setup` again. |
| An MCP integration reports that `pdd-kit` is not on `PATH`. | Start the agent from a shell where `pdd-kit --version` works. |

In the table, `PLATFORM` is the name of your system, such as `linux-x64-gnu`, `darwin-arm64`, or `win32-x64-msvc`.

## Get more help

- For full install steps and options, see [Install PDD Kit](installation.md).
- To verify each agent's integration, see [Verify your install](../reference/verifying-your-install.md).
- To report a bug or ask a question, see [Support](../../SUPPORT.md).
