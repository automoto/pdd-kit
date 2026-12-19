# PDD Kit for Gemini CLI

The `pdd-kit` extension gives Gemini CLI skills and tools for formal verification. You describe how your code should behave. Gemini turns that into rules you can review, writes proofs, and runs a verifier to check them.

## What you get

- **Skills** are instructions Gemini follows to write a specification (spec), test it against examples, and prove that the code meets it.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when Gemini first needs them.
- **`ast_grep`** searches local code by structure. For example, Gemini can find calls to `insert` across line breaks without matching comments. The local `pdd-kit` server provides this tool through the Model Context Protocol (MCP).
- **`pldb`** is a remote MCP server that lets Gemini look up published proof techniques in research papers.
- **`GEMINI.md`**: a short file that sends verification requests to the skills.
- **`/pdd-status`** shows the [verification checklist](#see-the-checklist).
- **`/pdd-graph`** shows the same run as a map of its steps and each move back. Add `flow` for a flow chart, or `mermaid` for Mermaid.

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
| `lean4`, `lean-proof`, `lean-mwe` | Help with native Lean projects and the Lean proofs that LemmaScript generates. |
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

   Look for Gemini CLI in the installer summary. If it's missing, check that `gemini` is on your `PATH`, then run `pdd-kit setup`.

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
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. Gemini can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” Gemini can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, Gemini can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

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
