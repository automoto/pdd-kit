# Troubleshooting

This guide is for developers who hit an error while installing or configuring PDD Kit. Find the message your terminal printed and follow the matching fix. To check each part of an install step by step, see [Verify your install](../reference/verifying-your-install.md).

## Installer and setup problems

The following table matches each common installer or `pdd-kit setup` message to its fix:

| The output says | Fix |
| --- | --- |
| Node.js is missing or cannot run TypeScript. | Install a current Node.js LTS and check `node --version` and `npm --version` in the terminal where you run the installer. Make sure `NODE_OPTIONS` doesn't disable type stripping. |
| The installer cannot find or download the release. | Check access to `github.com` and `raw.githubusercontent.com`. If the latest release lookup fails, choose a [published tag](https://github.com/githubnext/pdd-kit/releases) and pass [the exact version](installation.md#choose-options) with `--version` or `-Version`. No GitHub sign-in is required. |
| `PDD Kit can't load its native module for PLATFORM` | The `Load errors` line gives the error codes of the release's native module, which does not load. Run the installer again with the same options as before. If the error stays, [open an issue](https://github.com/githubnext/pdd-kit/issues) with the error and the output of `pdd-kit setup --dry-run`. Remove any private path or secret first. To confirm a fix, see [Check the `ast_grep` native module](../reference/verifying-your-install.md#check-the-ast_grep-native-module) and [Structural source search](../../packages/core/docs/ast-grep.md). |
| `No release of PDD Kit is built for this machine`, or a release `has no build for this machine` | No release has a build for your machine. To build PDD Kit from source, see [Contributing](../../CONTRIBUTING.md). That build needs Rust and a C compiler. |
| A checkout install warns that `ast_grep` is unavailable. | The native module of the checkout did not build. Install Rust and a C compiler, as [Prepare a checkout](../../CONTRIBUTING.md#prepare-a-checkout) describes. Then run the installer again. |
| `~/.pdd-kit` is a link, or not a folder. | Make `~/.pdd-kit` a folder, or move it away. Then run the installer again. |
| `… is not on PATH, and agents need pdd-kit there`, or `pdd-kit: command not found` | Add `~/.local/bin` to your `PATH` with the command that the installer prints, then open a new terminal. On Windows, open a new terminal. |
| Your agent isn't in the install summary, or setup says `not found: no … in an absolute PATH folder`. | Install the agent, or put its command in a folder that your `PATH` names by its full path. Setup skips relative entries such as `.`. Then run `pdd-kit setup` again. |
| Setup says the agent has a `pdd-kit` integration from another source. | Remove that integration with the command setup prints. Then run `pdd-kit setup` again. |
| Setup failed for an agent. | Fix what the reason says, then run `pdd-kit setup` again. |
| An MCP integration reports that `pdd-kit` is not on `PATH`. | Start the agent from a shell where `pdd-kit --version` works. |

In the table, `PLATFORM` is the name of your system, such as `linux-x64-gnu`, `darwin-arm64`, or `win32-x64-msvc`.

## Verus trust account problems

The Verus trust account builds each checkout in a folder that only you can change, and refuses any other folder with an `ACCOUNT TARGET` line. The following table matches each problem to its fix:

| Problem | Fix |
| --- | --- |
| `~/.pdd-kit/verus/targets` takes a lot of disk space. | The Verus trust account builds each checkout in its own folder there, and Cargo's build output grows with each crate and each toolchain. To clear it, remove the folder: `rm -rf ~/.pdd-kit/verus/targets`. The next trust check builds again from scratch. `pdd-kit uninstall --purge` removes it too. If `PDD_KIT_TOOLS_HOME` is set, the folder is `verus/targets` beside that folder. |
| `ACCOUNT TARGET: … isn't a folder of its own`, `belongs to another user`, or `has mode …, not 700` | The account builds only in a folder that is yours alone. Remove the folder that the message names, and the account makes it again with mode 700. Or set `CARGO_TARGET_DIR` to a folder for the account's builds. |
| `ACCOUNT TARGET: …, on the way to the account's builds, has mode …, which lets others write in it` | Each folder above the account's folder must be writable by you alone, unless it is sticky, as `/tmp` is. Run `chmod go-w` on the folder that the message names. Or set `CARGO_TARGET_DIR` to a folder of your own. |
| On macOS, `ACCOUNT TARGET: …, on the way to the account's builds, can be changed by others: its access list lets …` | An access list entry lets another user or group change that folder or what it holds. macOS doesn't show such entries in the mode. List them with `ls -led <folder>`, and remove the one that the message names with `chmod -a "<entry>" <folder>`. Or set `CARGO_TARGET_DIR` to a folder of your own. |
| `ACCOUNT TARGET: …, so pdd-kit can't tell that the build folder … is yours alone` | A system tool that the account asks about the folder (`ls` on macOS; `whoami`, `icacls` or PowerShell on Windows) failed, printed something the account can't read, or didn't answer within 10 seconds. Run the command again. If it keeps failing, fix what the message says the tool printed. |
| On Windows, `ACCOUNT TARGET: … isn't yours alone` | The account builds only in a folder whose access list gives access to you alone, with no entry inherited from the folder above. PDD Kit sets that list with `icacls` when it makes the folder. Remove the folder that the message names, and the account makes it again. |
| On Windows, `ACCOUNT TARGET: … is on the way to the account's builds, and other users can change it` | Each folder above the account's folder must be owned by you or by Windows, and must not let another user delete, rename or replace what it holds, or change its access list. Keep PDD Kit's folder in your user profile, which is the default. Or set `CARGO_TARGET_DIR` to a folder of your own in your profile. |
| On Windows, `ACCOUNT TARGET:` with `SystemRoot isn't an absolute folder on a drive` or `but Windows loaded its own libraries from …` | The account runs Windows' own `whoami`, `icacls` and PowerShell only from the `System32` folder that Windows itself loaded. Set `SystemRoot` to Windows' folder, such as `C:\Windows`, in the shell that runs `pdd-kit`. |

## Get more help

- For full install steps and options, see [Install PDD Kit](installation.md).
- To verify each agent's integration, see [Verify your install](../reference/verifying-your-install.md).
- To report a bug or ask a question, see [Support](../../SUPPORT.md).
