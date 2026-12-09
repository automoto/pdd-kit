# Verify your install

This reference is for developers who installed PDD Kit. Use it to confirm that each part works: the `pdd-kit` command, the release download, each agent's integration, and the tools in a session. To install PDD Kit, see [Install PDD Kit](../getting-started/installation.md).

In this reference, `PDD_KIT_DIR` is the folder that the installer used: `~/.pdd-kit/app`, or your checkout.

## Check the `pdd-kit` command

In a new terminal, run:

```bash
pdd-kit --version
```

The output is the version, for example `pdd-kit 0.1.0-alpha.1`.

If the shell does not find `pdd-kit`, add `~/.local/bin` to your `PATH` with the line that the installer printed. On Windows, open a new terminal. The installer added the folder of the command to your user `PATH`.

## Check the `ast_grep` native module

The `ast_grep` tool needs the native module of PDD Kit. To check that the module loads, run this command. It changes nothing:

```bash
pdd-kit setup --dry-run
```

The output lists what setup would do for each agent. The last line is `ast_grep: PDD Kit's native module loads.`

If the last line says `ast_grep is unavailable`, run the installer again. The installer tells you what the module needs.

## Check a release download

The installer checks each release archive before it installs it. To check an archive yourself, use the [GitHub CLI](https://cli.github.com), signed in:

1. Download the archive for your system and the release's `SHA256SUMS`:

   ```bash
   gh release download vVERSION -R githubnext/pdd-kit -p 'pdd-kit-VERSION-PLATFORM.*' -p SHA256SUMS
   ```

   Replace `VERSION` with the release's version, such as `0.1.0-alpha.1`. Replace `PLATFORM` with your system, such as `linux-x64`, `darwin-arm64` or `win32-x64`.

1. Check the SHA-256 of the archive. On Linux, run:

   ```bash
   sha256sum --check --ignore-missing SHA256SUMS
   ```

   On macOS, run `shasum -a 256 --check --ignore-missing SHA256SUMS`. The output names the archive, followed by `OK`.

   On Windows, run these commands in PowerShell. The output is `True`:

   ```powershell
   $file = 'pdd-kit-VERSION-win32-x64.zip'
   (Get-FileHash $file -Algorithm SHA256).Hash -eq ((Select-String -Path SHA256SUMS -Pattern $file -SimpleMatch).Line -split '\s+')[0]
   ```

1. Verify the build provenance of the archive. On Windows, the archive ends in `.zip`:

   ```bash
   gh attestation verify pdd-kit-VERSION-PLATFORM.tar.gz --repo githubnext/pdd-kit
   ```

   In a terminal, the output says `✓ Verification succeeded!`. It names the workflow that built the archive, `.github/workflows/release.yml`, at the release's tag. If the archive does not match an attestation from this repository, the command exits with an error.

## Check your agent's integration

For each agent that it configured, setup printed a check command. The following table shows that command and what its output contains:

| Agent | Run | The output shows |
| --- | --- | --- |
| Atomic | `atomic list` | `PDD_KIT_DIR/apps/atomic-extension` |
| Pi | `pi list` | `PDD_KIT_DIR/apps/pi-extension` |
| Claude Code | `claude plugin details pdd-kit@pdd-kit` | The PDD Kit skills and two MCP servers |
| Codex | `codex mcp list` | `pdd-kit`, with the full path of the installed `pdd-kit` command and the argument `mcp`, and `pldb`, with `https://pldb.kirancodes.me/mcp` |
| Copilot CLI | `copilot plugin list` | `pdd-kit@pdd-kit`, enabled |
| Droid | `droid plugin list` | The plugin, `Enabled` |
| Gemini CLI | `gemini extensions list` | `pdd-kit`, with the `pdd-kit` and `pldb` MCP servers and the PDD Kit skills |
| Kiro CLI | `ls ~/.kiro/powers/installed/pdd-kit` | The installed power |
| OpenCode | Open `~/.config/opencode/opencode.json` | The `file://` URL of `PDD_KIT_DIR/apps/opencode-plugin` in the `plugin` list |
| Amp | `amp plugins list` | `pdd-kit`, with the tool `ast_grep`. Amp lists plugins only when you are signed in. |

For more checks in an agent, open its section.

<details>
<summary>Atomic and Pi</summary>

1. Start `atomic`, or `pi`, in a project.
1. Run `!pdd-kit help`. The command prints its usage.
1. Type `/skill:pdd-`. The completion lists the PDD Kit skills.
1. Run `/mcp`. The list includes `pldb`.

</details>

<details>
<summary>Claude Code</summary>

In your project folder, run:

```bash
claude mcp list
```

The output shows `plugin:pdd-kit:pldb` and `plugin:pdd-kit:pdd-kit` as `✔ Connected`. In a folder that is new to Claude Code, first run `claude` there once and trust the folder.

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

After the integration checks pass, start your agent in a project. Then ask for these two things:

1. **A structural search**, if your integration serves `ast_grep`. For example: "Use ast_grep to list every function in src/." The answer lists the functions, with their files and line numbers. If the agent reports that the native module is missing, see [Check the `ast_grep` native module](#check-the-ast_grep-native-module).
1. **A proof**, for example: "Prove that src/cache.rs::insert keeps the capacity bound." The agent loads the `pdd-kit-manual` skill. It then says which path it takes: a plan, or inline work for a small function.

## Next steps

If a check fails, see [Troubleshooting](../getting-started/installation.md#troubleshooting) in the installation guide, or the guide for your agent.
