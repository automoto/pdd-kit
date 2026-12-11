# PDD Kit for Copilot CLI

Proof-Driven Development Kit (PDD Kit) adds formal verification to Copilot CLI. You ask for a proof in plain words, and PDD Kit reports what is [proved](../../docs/reference/glossary.md#proved), [tested](../../docs/reference/glossary.md#tested) and [trusted](../../docs/reference/glossary.md#trusted). The `pdd-kit` plugin brings it into GitHub Copilot CLI.

## What you get

- **The PDD Kit [skills](../../docs/reference/glossary.md#skill)**: instructions that Copilot loads when your request needs them. Describe what you want, and Copilot picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Copilot uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` [MCP server](../../docs/reference/glossary.md#mcp-server) serves it. An MCP server is a helper program that gives Copilot tools.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **The proof tools**, such as Verus: start Copilot from a shell where you ran `eval "$(pdd-kit tool env)"`, and the commands that Copilot runs find them.

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the [spec](../../docs/reference/glossary.md#spec), and two [reviewers](../../docs/reference/glossary.md#reviewers-and-adversaries) check it. |
| `pdd-prove` | Proves the code, and two [adversaries](../../docs/reference/glossary.md#reviewers-and-adversaries) test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a [proof backend](../../docs/reference/glossary.md#proof-backend). |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with the Lean proofs that LemmaScript writes. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- Copilot CLI.
- Node.js 24.20 or later on your `PATH`. To check, run `node --version`.

## Install

1. Run the PDD Kit installer. On macOS and Linux, run:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
   ```

   On Windows, run in PowerShell:

   ```powershell
   irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
   ```

   If the download fails with a `404` error, use the command in [Install with your GitHub sign-in](../../docs/getting-started/installation.md#install-with-your-github-sign-in). It takes the same options.

   The installer runs [setup](../../docs/reference/glossary.md#setup), which adds PDD Kit to each agent that it finds. Its table has a row for Copilot CLI, with the command that checks it:

   ```text
   Copilot CLI  installed  copilot plugin list
   ```

   If the row says `not found`, install Copilot CLI, then run `pdd-kit setup`.

2. Restart Copilot CLI: quit it, then run `copilot` again.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal`, which adds PDD Kit to no agent:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --minimal
   ```

   On Windows, run in PowerShell:

   ```powershell
   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Minimal
   ```

2. Install the plugin from one of these sources. A marketplace is a source of plugins.

   - **From GitHub:**

     ```sh
     copilot plugin marketplace add githubnext/pdd-kit
     copilot plugin install pdd-kit@pdd-kit
     ```

   - **From PDD Kit's folder**, `~/.pdd-kit/app`, or a checkout. Replace `PDD_KIT_DIR` with its path:

     ```sh
     copilot plugin marketplace add PDD_KIT_DIR
     copilot plugin install pdd-kit@pdd-kit
     ```

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

1. Run `copilot plugin list`. It shows `pdd-kit@pdd-kit` as enabled.
2. Run `copilot skill list` and `copilot mcp list`. The first shows the PDD Kit skills under **Plugin skills**. The second shows `pdd-kit` and `pldb` under **Plugin servers**.

## Try it

In your project folder, start Copilot CLI with `copilot`, and ask:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
```

Use your own function, and the behavior that must always hold. The chat ends with a report: **pass**, **blocked** or **fail**. Only a pass is a proof.

<details>
<summary>What happens after you ask</summary>

PDD Kit proves Rust with Verus, TypeScript with LemmaScript, and C and C# with Pulse. It checks protocols and state machines with a TLA+ model. Name the function in your own words, or as `FILE::FUNCTION`.

These words are in the plan and the report:

- **[Spec](../../docs/reference/glossary.md#spec)**: what the code must do, as contracts that the [proof tool](../../docs/reference/glossary.md#proof-tool) checks. The proof tool is the checker that a [proof backend](../../docs/reference/glossary.md#proof-backend) installs.
- **[Proved](../../docs/reference/glossary.md#proved)**: the proof checker ran and passed.
- **[Tested](../../docs/reference/glossary.md#tested)**: tests check it, but it is not proved.
- **[Trusted](../../docs/reference/glossary.md#trusted)**: assumed without proof, with its reason written next to it.

For your request, PDD Kit does these steps:

1. It asks what the code and tests do not settle. Answer in the chat.
2. It writes a [plan](../../docs/reference/glossary.md#plan) in `.pdd-kit/plans/SLUG/`: the [spec](../../docs/reference/glossary.md#spec), and [SPOTs](../../docs/reference/glossary.md#spot), small examples that the spec must allow or reject. `SLUG` is the plan folder's name, which the agent chooses and reports. Two reviewers check the plan.
3. You read the plan. To approve it, say "Prove the plan" in the chat. The agent keeps the `Status:` line at the top of `decisions.md` in the plan folder, so do not edit it.
4. It installs the [proof tool](../../docs/reference/glossary.md#proof-tool) that it needs, and proves the code.
5. Two adversaries test for what the proof can't show, such as a spec that doesn't match what you meant.
6. It adds the proof check to your build and CI. The report says how they now check the proof.

For one small, pure function, it skips the plan.

The report starts with the outcome. A **pass** means that each part is proved, attacked and in your build. A **blocked** report names what stops the proof, and a **fail** report names what is still open. Then the report marks each claim as [proved](../../docs/reference/glossary.md#proved), [tested](../../docs/reference/glossary.md#tested) or [trusted](../../docs/reference/glossary.md#trusted). After a **blocked** report, fix the blocker that it names, then ask again. After a **fail** report, read what is still open, then ask the agent to keep working on it.

</details>

## Update

Run the installer again, then start a new session. If you installed the plugin by hand from GitHub, run these commands instead:

```sh
copilot plugin marketplace update pdd-kit
copilot plugin update pdd-kit
```

Then `copilot plugin list` still shows `pdd-kit@pdd-kit`.

To keep a removed Copilot CLI out, see [Remove PDD Kit from Copilot CLI](#remove-pdd-kit-from-copilot-cli).

## Remove PDD Kit from Copilot CLI

To remove the plugin, run these commands, then restart Copilot CLI:

```sh
copilot plugin uninstall pdd-kit
copilot plugin marketplace remove pdd-kit
```

Then `copilot plugin list` no longer shows `pdd-kit@pdd-kit`.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Copilot CLI again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

```bash
pdd-kit setup --agents claude,codex
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex
```

On Windows, run the installer in PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,codex
```

To remove PDD Kit everywhere, run `pdd-kit uninstall`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| The `pdd-kit` MCP server does not start. | See [Fix a server that does not start](#fix-a-server-that-does-not-start). |
| `copilot plugin marketplace add githubnext/pdd-kit` cannot fetch the repository. | Check that your GitHub account can read `githubnext/pdd-kit`. Then run `/login` in Copilot CLI. |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Copilot CLI, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Start Copilot CLI from that shell, and run `copilot mcp list` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Copilot CLI](../../docs/agent-guides/agent-integrations.md#copilot-cli) in How each agent integration works.
