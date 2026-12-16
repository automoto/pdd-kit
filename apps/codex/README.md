# PDD Kit for Codex

Proof-Driven Development Kit (PDD Kit) adds formal verification to Codex. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. It comes in two parts: the `pdd-kit` plugin adds the skills and `pldb`, and setup adds the `pdd-kit` MCP server to Codex. Codex itself has none of them.

## What you get

- **The PDD Kit skills**: instructions that Codex loads when your request needs them. Describe what you want, and Codex picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Codex uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` MCP server serves it, in the folder where you run Codex. An MCP server is a helper program that gives Codex tools.
- **`pldb`**: an MCP server in the plugin that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **`$pdd-status`**: Codex shows the checklist of where verification stands. See [See the checklist](#see-the-checklist).

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the spec, and two reviewers check it. |
| `pdd-prove` | Proves the code, and two adversaries test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a proof backend. |
| `pdd-status` | Shows the checklist of where verification stands, only when you run it. |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with the Lean proofs that LemmaScript writes. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- The Codex CLI.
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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Codex, with the command that checks it:

   ```text
   Codex        installed  codex mcp list
   ```

   If the row says `not found`, install Codex, then run `pdd-kit setup`.

2. Restart Codex: quit it, then run `codex` again.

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

2. Add the marketplace, a source of plugins. From GitHub, run `codex plugin marketplace add githubnext/pdd-kit`. From a checkout, run `codex plugin marketplace add PDD_KIT_DIR`, with the checkout's path.
3. Install the plugin: `codex plugin add pdd-kit@pdd-kit`.
4. From your home folder, add the `pdd-kit` MCP server:

   ```sh
   codex mcp add pdd-kit -- "$HOME/.local/bin/pdd-kit" mcp
   ```

   On Windows, use the full path of `pdd-kit.cmd` that the installer reports. A full path keeps Codex from running a `pdd-kit` that a project supplies.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

Run `codex mcp list`. It shows `pdd-kit`, with the full path of the `pdd-kit` command and the argument `mcp`, and `pldb`.

## Try it

In your project folder, start Codex with `codex`, and ask:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
```

Use your own function, and the behavior that must always hold. The chat ends with a report: **pass**, **blocked** or **fail**. Only a pass is a proof.

<details>
<summary>What happens after you ask</summary>

PDD Kit proves Rust with Verus, TypeScript with LemmaScript, and C and C# with Pulse. It checks protocols and state machines with a TLA+ model. Name the function in your own words, or as `FILE::FUNCTION`.

These words are in the plan and the report:

- **Spec**: what the code must do, as contracts that the proof tool checks. The proof tool is the checker that a proof backend installs.
- **Proven**: the proof checker ran and passed.
- **Tested**: tests check it, but it is not proven.
- **Trusted**: assumed without proof, with its reason written next to it.

For your request, PDD Kit does these steps:

1. It asks what the code and tests do not settle. Answer in the chat.
2. It writes a plan and a research page for each entrypoint. Start at `plans/__plan__.md` for the guarantees or `research/__research__.md` for the evidence. Two reviewers check the spec and its SPOTs, small examples that the spec must allow or reject.
3. Read the plan, including **Decisions**. The agent keeps the `Status:` line at the top of the plan. When it says `Status: ready to prove`, say "Prove the plan" in the chat to approve it.
4. It installs the proof tool that it needs, and proves the code.
5. Two adversaries test for what the proof can't show, such as a spec that doesn't match what you meant.
6. It adds the proof check to your build and CI. The report says how they now check the proof.

For one small, pure function, it skips the plan.

The report starts with the outcome. A **pass** means that each part is proven, attacked and in your build. A **blocked** report names what stops the proof, and a **fail** report names what is still open. Then the report marks each claim as proven, tested or trusted. After a **blocked** report, fix the blocker that it names, then ask again. After a **fail** report, read what is still open, then ask the agent to keep working on it.

</details>

## See the progress under the chat box

Codex can show where PDD Kit's work stands in the line under the chat box, and update it each second:

```text
⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan
```

This line is an experimental Codex feature, so you turn it on yourself:

1. Run `codex features enable tui_extensions_statusline`. In Codex, `/experimental` and then **Custom status line** does the same.
2. Restart Codex: quit it, then run `codex` again.
3. Type `/statusline`, choose **Choose a status line provider**, then **PDD Kit progress**.

The PDD Kit line replaces Codex's own items in that line, such as the model and the folder. To get them back, choose **Default status line** in the same menu. When no plan is running, the line says `No verification in progress`. It returns to that message on the first refresh at least five seconds after verification finishes.

The `pdd-kit` MCP server draws the line, so `codex mcp list` must show it. If the line says `Status line unavailable`, check that your project's `.codex/config.toml` does not define its own server named `pdd-kit`. If it says `Status line failed`, choose **PDD Kit progress** in `/statusline` again.

## See the checklist

Codex has no slash commands for plugins, so the checklist is a skill. Type `$pdd-status`, pick **pdd-status (pdd-kit)**, and press Enter: Codex inserts `$pdd-kit:pdd-status`. The model runs `pdd-kit tool progress show --format checklist` in the project folder and replies with its output in a code block:

```text
refunds · 6% done
Now:  Working out what it should do
Next: Choose how to check it

● Plan                                       0 of 5 done
  ● What it should do, and how to check it   now
  ○ Contracts written and checked            to do
  ...
Recorded by pdd-kit on this machine. CI's trust gate decides what's proven.
```

- Add `links`, as in `$pdd-kit:pdd-status links`, to number each step and answer that opens part of the chat.
- Add a number, as in `$pdd-kit:pdd-status 3`, to see what number 3 opens: what happened at that step, and the chat around it.

Codex gives a plugin no way to show text without the model, so the model runs the command and repeats what it prints. That costs a model turn, the command may ask for your approval like any shell command, and the model could change the text, though the command tells it not to. If the command fails or prints nothing, the reply is one line that says so. The model doesn't start this skill on its own.

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Codex, in the project folder.

## Update

Run the installer again, then start a new session. If you added the marketplace by hand from GitHub, run these commands instead:

```sh
codex plugin marketplace upgrade pdd-kit
codex plugin add pdd-kit@pdd-kit
```

Then `codex mcp list` still shows `pdd-kit`.

To keep a removed Codex out, see [Remove PDD Kit from Codex](#remove-pdd-kit-from-codex).

## Remove PDD Kit from Codex

To remove PDD Kit from Codex, run these commands, then restart Codex:

```sh
codex mcp remove pdd-kit
codex plugin remove pdd-kit@pdd-kit
codex plugin marketplace remove pdd-kit
```

Then `codex mcp list` no longer shows `pdd-kit`.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Codex again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

```bash
pdd-kit setup --agents claude,copilot
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,copilot
```

On Windows, run the installer in PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,copilot
```

To remove PDD Kit everywhere, run `pdd-kit uninstall`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| Setup says that Codex already has an MCP server named `pdd-kit` that runs another command. | Run `codex mcp remove pdd-kit`, then `pdd-kit setup`. |
| `pdd-kit help mcp` says that `pdd-kit` has no command `mcp`. | Your PDD Kit is too old. Run the installer again. |
| `codex mcp list` does not show `pdd-kit`. | Run `pdd-kit setup`. It adds the server with the full path of the `pdd-kit` command. |
| The `pdd-kit` server does not start. | See [Fix a server that does not start](#fix-a-server-that-does-not-start). |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Codex, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Restart Codex, and run `codex mcp list` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Codex](../../docs/agent-guides/agent-integrations.md#codex) in How each agent integration works.
