# Verify your install

This reference is for developers who installed PDD Kit. Do the checks in this order: the `pdd-kit` command, the native module, your agent's [integration](glossary.md#integration), and then the tools in a session. Check a release download only if you downloaded an archive yourself. To install PDD Kit, see [Install PDD Kit](../getting-started/installation.md).

In this reference, [`PDD_KIT_DIR`](glossary.md#pdd_kit_dir) is the folder that the installer used: `~/.pdd-kit/app`, or your checkout.

## Check the `pdd-kit` command

In a new terminal, run:

```bash
pdd-kit --version
```

The output is the version, for example `pdd-kit 0.1.0-alpha.1`.

If the shell does not find `pdd-kit`, add the folder of the command to your `PATH`. Then open a new terminal, and run `pdd-kit --version` again.

<details>
<summary>Add the command's folder to your PATH</summary>

The installer printed the line to add. If you do not have it, use the line for your shell:

| Shell | Run |
| --- | --- |
| bash | `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc` |
| zsh | `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc` |
| fish | `fish_add_path ~/.local/bin` |
| Other | `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.profile` |

On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your user `PATH`. Open a new terminal. If `pdd-kit` is still not found, add the folder to your user `PATH` in **Settings** > **Environment variables**.

</details>

## Check the `ast_grep` native module

[`ast_grep`](glossary.md#ast_grep) is a tool that searches code by its structure. It needs the [native module](glossary.md#native-module), the compiled part of PDD Kit. To check that the module loads, run this command. It changes nothing:

```bash
pdd-kit setup --dry-run
```

[Setup](glossary.md#setup) is the step that adds PDD Kit to each agent. With `--dry-run`, it only lists what it would do for each agent. The last line of the output shows if the module loads:

```text
ast_grep: PDD Kit's native module loads.
```

If the module does not load, the output ends with the platform, the error codes and what to do. For a release on Linux, it is similar to this:

```text
ast_grep is unavailable: PDD Kit can't load its native module for linux-x64-gnu.
  Load errors: ERR_DLOPEN_FAILED; module pdd-kit-natives.linux-x64-gnu.node; platform linux-x64-gnu; PDD Kit 0.1.0-alpha.3
  Run PDD Kit's installer again. If the module still doesn't load, report it at https://github.com/githubnext/pdd-kit/issues with this message and the output of pdd-kit setup --dry-run, after you remove any private path or secret they show.
```

The `Load errors` line holds only error codes, the module's file name, the platform and the PDD Kit version. It never holds the loader's own text, which can name private paths.

In that case, do these steps:

1. Run the installer again. On macOS or Linux, run `curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash`. On Windows, run `irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex` in PowerShell.
1. Run `pdd-kit setup --dry-run` again, and restart your agent.
1. If the module still does not load, [open an issue](https://github.com/githubnext/pdd-kit/issues). Include the output of `pdd-kit setup --dry-run`. Remove any private path or secret from it first.

A release includes the module, so you need no compiler. Only a checkout builds the module, with Rust and a C compiler, as [CONTRIBUTING.md](../../CONTRIBUTING.md#prepare-a-checkout) says.

Without the module, PDD Kit works. Your agent can still use text search and its other tools.

If the module loads and your agent still cannot use `ast_grep`, check your agent's integration. Use the table in [Check your agent's integration](#check-your-agents-integration). Then run `pdd-kit setup` to add PDD Kit to the agent again, and restart the agent.

## Check a release download

The installer checks each release archive before it installs it. Do this check if you downloaded an archive yourself, to confirm that it came from this repository and did not change. Each release has a `SHA256SUMS` file with the checksum of each archive. You need the [GitHub CLI](https://cli.github.com), signed in with `gh auth login`. Run the commands in one folder:

1. Download the archive for your system and the release's `SHA256SUMS`. If you already have the archive, put it in this folder, and leave out the `-p 'pdd-kit-…'` pattern:

   ```bash
   gh release download vVERSION -R githubnext/pdd-kit -p 'pdd-kit-VERSION-PLATFORM.*' -p SHA256SUMS
   ```

   Replace `VERSION` with the release's version, such as `0.1.0-alpha.1`. For the version that you installed, run `pdd-kit --version`, and use the number without `pdd-kit`. For an archive that you have, the version is in its file name.

   Replace `PLATFORM` with your system: `linux-x64`, `linux-arm64`, `linux-x64-musl`, `linux-arm64-musl`, `darwin-arm64`, `darwin-x64`, `win32-x64` or `win32-arm64`. `darwin` is macOS. Use `arm64` for Apple silicon or other ARM processors, and `x64` for Intel and AMD processors. On Linux with musl, such as Alpine Linux, add `-musl`. The Windows archives end in `.zip`, and the others end in `.tar.gz`.

1. Check the SHA-256 of the archive. On Linux, run:

   ```bash
   sha256sum --check --ignore-missing SHA256SUMS
   ```

   On macOS, run `shasum -a 256 --check --ignore-missing SHA256SUMS`. The output names the archive, followed by `OK`.

   On Windows, run these commands in PowerShell, with `win32-arm64` in place of `win32-x64` on an ARM processor. The output is `True`:

   ```powershell
   $file = 'pdd-kit-VERSION-win32-x64.zip'
   (Get-FileHash $file -Algorithm SHA256).Hash -eq ((Select-String -Path SHA256SUMS -Pattern $file -SimpleMatch).Line -split '\s+')[0]
   ```

1. Verify the build provenance of the archive. This is a signed record, called an attestation, of the workflow that built the archive. On Windows, the archive ends in `.zip`:

   ```bash
   gh attestation verify pdd-kit-VERSION-PLATFORM.tar.gz --repo githubnext/pdd-kit
   ```

   In a terminal, the output says `✓ Verification succeeded!`. It names the workflow that built the archive, `.github/workflows/release.yml`, at the release's tag. If the archive does not match an attestation from this repository, the command exits with an error.

   Without a sign-in, `gh` cannot ask GitHub for the attestation. Instead, use the attestation bundle that the release ships, `pdd-kit-VERSION-provenance.sigstore.json`, which needs GitHub CLI 2.52 or later. Download it from the release, then run:

   ```bash
   gh attestation verify pdd-kit-VERSION-PLATFORM.tar.gz --bundle pdd-kit-VERSION-provenance.sigstore.json --repo githubnext/pdd-kit --cert-identity https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/vVERSION
   ```

If a check fails, do not use the archive. On macOS or Linux, a failed SHA-256 check prints `FAILED` after the archive name. In PowerShell, the output is `False`. Download the archive again from the [releases page](https://github.com/githubnext/pdd-kit/releases), and repeat the checks.

## Check your agent's integration

For each agent that it configured, setup printed a check command. The following table shows that command and what its output contains. An [MCP server](glossary.md#mcp-server) is a program that gives an agent more tools. The `pdd-kit` server serves `ast_grep`, and the `pldb` server searches research papers:

| Agent | Run | The output shows |
| --- | --- | --- |
| Atomic | `atomic list` | `PDD_KIT_DIR/apps/atomic-extension` |
| Pi | `pi list` | `PDD_KIT_DIR/apps/pi-extension` |
| Claude Code | `claude plugin details pdd-kit@pdd-kit` (the `pdd-kit` plugin from the `pdd-kit` marketplace) | The PDD Kit skills and two MCP servers: `pdd-kit` and `pldb` |
| Codex | `codex mcp list` | `pdd-kit`, with the full path of the installed `pdd-kit` command and the argument `mcp`, and `pldb`, with `https://pldb.kirancodes.me/mcp` |
| Copilot CLI | `copilot plugin list` | `pdd-kit@pdd-kit`, enabled |
| Droid | `droid plugin list` | The plugin, `Enabled` |
| Gemini CLI | `gemini extensions list` | `pdd-kit`, with the `pdd-kit` and `pldb` MCP servers and the PDD Kit skills |
| Kiro CLI | `ls ~/.kiro/powers/installed/pdd-kit` | The installed power |
| OpenCode | Open `~/.config/opencode/opencode.json` | The `file://` URL of `PDD_KIT_DIR/apps/opencode-plugin` in the `plugin` list |
| Amp | `amp plugins list` | `pdd-kit`, with the tool `ast_grep`. Amp lists plugins only when you are signed in. |

The PDD Kit skills are `pdd-kit-manual`, `pdd-setup`, `pdd-plan`, `pdd-prove` and `pdd-ship`, plus one skill for each proof backend. For more checks in an agent, open its section.

<details>
<summary>Atomic and Pi</summary>

1. Start `atomic`, or `pi`, in a project.
1. Run `!pdd-kit help`. The `!` prefix runs a shell command in the session. The command prints its usage.
1. Type `/skill:pdd-`. The list of suggestions shows the PDD Kit [skills](glossary.md#skill).
1. Run `/mcp`. The list includes `pldb`.

</details>

<details>
<summary>Claude Code</summary>

In your project folder, run:

```bash
claude mcp list
```

The output shows `plugin:pdd-kit:pldb` and `plugin:pdd-kit:pdd-kit` as `✔ Connected`. In a folder that is new to Claude Code, first run `claude` there once. When Claude Code asks whether you trust the folder, accept.

</details>

<details>
<summary>Copilot CLI</summary>

1. Run `copilot skill list`. The PDD Kit skills show under **Plugin skills**.
1. Run `copilot mcp list`. `pdd-kit` and `pldb` show under **Plugin servers**.

</details>

<details>
<summary>Droid</summary>

In your project folder, run `droid mcp list`. The output shows `pldb` and `pdd-kit` as `connected`.

</details>

<details>
<summary>Gemini CLI</summary>

In your project, run `gemini mcp list`. `pdd-kit` and `pldb` show as connected. Gemini CLI starts extension servers only in a folder that you trust.

</details>

<details>
<summary>Kiro CLI</summary>

Start `kiro-cli chat` and run `/powers`. The list shows `pdd-kit`.

</details>

<details>
<summary>OpenCode</summary>

1. Start OpenCode in your project.
1. Ask for a structural search, for example: "Use ast_grep to list every function in src/."

With OpenCode 2, you can also list the skills without a model. This command starts the OpenCode background service if it is not running:

```bash
opencode api GET /api/skill
```

After the service loads the plugin, the list includes `pdd-kit-manual`, `pdd-plan` and the other PDD Kit skills. If the first call returns an empty list, run the command again some seconds later. If you started the service only for this check, stop it with `opencode service stop`.

</details>

## Check the tools in a session

After the integration checks pass, start your agent in your project folder, for example with `claude` or `copilot`. Then ask for these two things:

1. **A structural search.** For example: "Use ast_grep to list every function in src/." The answer lists the functions, with their files and line numbers. With Kiro CLI, give the full path of the folder, because Kiro starts the tool in its own folder. If the agent reports that the native module is missing, see [Check the `ast_grep` native module](#check-the-ast_grep-native-module).
1. **A proof** of a function in your project. Name the function and the behavior, for example: "Prove that src/cache.rs::insert keeps the capacity bound." The agent loads the `pdd-kit-manual` skill. It then says which path it takes: a [plan](glossary.md#plan), or inline work for a small function.

<details>
<summary>What happens after you ask for a proof</summary>

All of this happens in the agent's chat:

1. **Plan.** For a plan, PDD Kit asks you what the code must do, where the code and tests do not say. It saves the plan in `.pdd-kit/plans/` in your project.
1. **Approve.** You read the plan, and approve it.
1. **Prove.** PDD Kit proves the code against the plan. When a check fails, your agent fixes the code or the proof, never the [spec](glossary.md#spec).
1. **Report.** The agent reports each claim as [proved](glossary.md#proved), [tested](glossary.md#tested) or [trusted](glossary.md#trusted). A claim is proved only when the [proof tool](glossary.md#proof-tool) ran and passed.

For one small, pure function, PDD Kit does the same work inline, without a plan. For more, see [Try it](../../README.md#try-it).

Before your first proof, note these points:

- **No extra install.** PDD Kit installs each [proof tool](glossary.md#proof-tool) the first time a request needs it. The `pdd-setup` skill does this when needed, so you do not run it yourself.
- **Languages.** Verus proves Rust, LemmaScript proves TypeScript, and Pulse proves C and C#. TLA+ checks a model of a protocol or state machine. Each of these [proof backends](glossary.md#proof-backend) has its own skill.
- **Approve a plan.** Read the plan, then tell the agent in the chat that you approve it.

These words appear in the report:

| Word | Meaning |
| --- | --- |
| [Spec](glossary.md#spec) | What the code must do, written as contracts that a proof can check. The plan holds it. |
| Claim | One statement in the report about your code. |
| [Proved](glossary.md#proved) | The proof tool checked the claim for every input that the spec covers. |
| [Tested](glossary.md#tested) | Tests check the claim, but it is not proved. |
| [Trusted](glossary.md#trusted) | PDD Kit assumes the claim without a proof, and gives the reason. |

</details>

## Next steps

If a check fails, see [Troubleshooting](../getting-started/installation.md#troubleshooting) in the installation guide, or the guide for your agent.
