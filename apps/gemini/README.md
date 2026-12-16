# PDD Kit for Gemini CLI

Proof-Driven Development Kit (PDD Kit) adds formal verification to Gemini CLI. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` extension brings it into Gemini CLI.

## What you get

- **The PDD Kit skills**: instructions that Gemini loads when your request needs them. Describe what you want, and Gemini picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Gemini uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` MCP server serves it. An MCP server is a helper program that gives Gemini tools.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **`GEMINI.md`**: a short file that sends verification requests to the skills.
- **`/pdd-status`**: Gemini shows the checklist of where verification stands. See [See the checklist](#see-the-checklist).

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the spec, and two reviewers check it. |
| `pdd-prove` | Proves the code, and two adversaries test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a proof backend. |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with the Lean proofs that LemmaScript writes. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- Gemini CLI.
- Node.js 24.20 or later, in a `PATH` folder given as an absolute path, such as `/usr/local/bin`. To check, run `node --version`.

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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Gemini CLI, with the command that checks it:

   ```text
   Gemini CLI   installed  gemini extensions list
   ```

   If the row says `not found`, install Gemini CLI, then run `pdd-kit setup`. A later run says `already linked`.

2. Restart Gemini CLI: quit it, then run `gemini` again.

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

2. In PDD Kit's extension folder, link the extension. Replace `PDD_KIT_DIR` with PDD Kit's folder, such as `~/.pdd-kit/app`:

   ```sh
   cd PDD_KIT_DIR/apps/gemini/.plugin-root
   gemini extensions link . --consent
   ```

   `--consent` accepts Gemini CLI's notice about extensions from other publishers.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

1. Run `gemini extensions list`. The `pdd-kit` entry lists the `pdd-kit` and `pldb` MCP servers and the PDD Kit skills.
2. In your project folder, run `gemini mcp list`. `pdd-kit` and `pldb` show as connected. Gemini CLI starts them only in a folder that you trust. If you declined the trust prompt, run `/permissions`, then restart Gemini CLI.

## Try it

In your project folder, start Gemini CLI with `gemini`, and ask:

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

## See the progress in the chat

While PDD Kit works on a plan, Gemini CLI shows where it stands. After a tool call, if the step has changed, the chat gets one line:

```text
ℹ ⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan [pdd-kit-progress]
```

The line shows only in a project where a plan or a quick check is under way, and only when the step changes. A step shows once in each session. Gemini CLI has no status line that an extension can fill, so each line stays in the chat. With `gemini -p`, the line goes to the error output, as `Hook system message: ⊢ PDD …`.

The extension's hook, `pdd-kit-progress`, writes the line. To turn it off:

- **In one project:** in Gemini CLI, run `/hooks disable pdd-kit-progress`. Gemini CLI saves this in the project's `.gemini/settings.json`.
- **Everywhere:** add the hook's name to `hooksConfig.disabled` in `~/.gemini/settings.json`:

  ```json
  { "hooksConfig": { "disabled": ["pdd-kit-progress"] } }
  ```

To turn it on again, remove the name from the list. Restart Gemini CLI after you edit a settings file.

## See the checklist

Type `/pdd-status` in Gemini CLI. The list shows it as `pdd-status  [pdd-kit] Show where PDD Kit's verification run stands`. Gemini runs `pdd-kit tool progress show --format checklist` in the project folder and replies with its output in a code block:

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

- `/pdd-status links` numbers each step and answer that opens part of the chat.
- `/pdd-status 3` shows what number 3 opens: what happened at that step, and the chat around it.

Gemini CLI gives a plugin no way to show text without the model, so the model runs the command and repeats what it prints. That costs a model turn, the command may ask for your approval like any shell command, and the model could change the text, though the command tells it not to. If the command fails or prints nothing, the reply is one line that says so. If you have your own command named `pdd-status`, Gemini CLI renames this one `/pdd-kit:pdd-status`. Gemini CLI loads an extension's commands only in a folder that you trust, when folder trust is on.

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Gemini CLI, in the project folder.

## Update

The extension reads PDD Kit's folder. Run the installer again, then start a new session.

Then `gemini extensions list` still shows `pdd-kit`.

To keep a removed Gemini CLI out, see [Remove PDD Kit from Gemini CLI](#remove-pdd-kit-from-gemini-cli).

## Remove PDD Kit from Gemini CLI

To remove the extension, run this command, then restart Gemini CLI:

```sh
gemini extensions uninstall pdd-kit
```

Then `gemini extensions list` no longer shows `pdd-kit`.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Gemini CLI again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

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
| `pdd-kit` shows as disconnected in `gemini mcp list`. | Trust your project folder: run `/permissions` in Gemini CLI. If `pdd-kit help mcp` has no command `mcp`, run the installer again. Otherwise, see [Fix a server that does not start](#fix-a-server-that-does-not-start). |
| `gemini extensions link` refuses, because the extension is installed. | Run `gemini extensions uninstall pdd-kit`, then link it again. You need this after you move PDD Kit's folder. |
| On Windows, a project folder holds a `node.exe`. | npm's `gemini.cmd` runs that `node.exe` before Gemini CLI starts. Start Gemini CLI only in folders that you trust. |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Gemini CLI, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Restart Gemini CLI, and run `gemini mcp list` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Gemini CLI](../../docs/agent-guides/agent-integrations.md#gemini-cli) in How each agent integration works.
