# PDD Kit for Droid

The `pdd-kit` plugin gives Factory's Droid CLI skills and tools for formal verification. You describe how your code should behave. Droid turns that into rules you can review, writes proofs, and runs a verifier to check them.

## What you get

- **Skills** are instructions Droid follows to write a specification (spec), test it against examples, and prove that the code meets it.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when Droid first needs them.
- **`ast_grep`** searches local code by structure. For example, Droid can find calls to `insert` across line breaks without matching comments. The local `pdd-kit` server provides this tool through the Model Context Protocol (MCP).
- **`pldb`** is a remote MCP server that lets Droid look up published proof techniques in research papers.
- **Verification progress in the status line**, if you agree: a line under the prompt, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`. See [Show progress in the status line](#show-progress-in-the-status-line).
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

- Droid.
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

   Look for Droid in the installer summary. If it's missing, check that `droid` is on your `PATH`, then run `pdd-kit setup`.

2. Restart Droid: quit it, then run `droid` again.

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
     droid plugin marketplace add githubnext/pdd-kit
     droid plugin install pdd-kit@pdd-kit --scope user
     ```

   - **From PDD Kit's folder**, `~/.pdd-kit/app`, or a checkout. Replace `PDD_KIT_DIR` with its path. Droid names the marketplace after the folder, such as `app`, and `droid plugin marketplace list` shows the name. Replace `MARKETPLACE_NAME` with it:

     ```sh
     droid plugin marketplace add PDD_KIT_DIR
     droid plugin install pdd-kit@MARKETPLACE_NAME --scope user
     ```

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

In your project folder, run `droid plugin list` and `droid mcp list`. The plugin shows as `Enabled`, and `pldb` and `pdd-kit` show as `connected`.

## Show progress in the status line

Setup offers to set Droid's status line to PDD Kit's, which shows where verification stands in your project. It asks in a terminal. The installer runs setup without one, so after an install run:

```bash
pdd-kit setup --agents droid
```

Answer `y`. To add it without the question, run `pdd-kit setup --agents droid --status-line yes`. If you answer no, setup doesn't ask again.

Setup changes only `statusLine` in `~/.factory/settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "'/Users/you/.local/bin/pdd-kit' tool progress status-line droid",
  "padding": 0
}
```

Droid has no timer for the status line. It runs the command again after each model response, so a step that a skill records shows after the next response. On the first response at least five seconds after verification finishes, the bar disappears. With no progress to show and no other status line, Droid shows `⊢ PDD · No verification in progress`. Droid shows the status line only in a folder that you trust.

If you already have a status line, it keeps showing, above PDD Kit's line, and setup gives the status line one more row, up to 3. Setup keeps its `padding`. Setup saves your command in `~/.pdd-kit/statusline/droid.json`, and PDD Kit's command runs it first. Only you can read the saved command, and setup never prints it. On Windows, setup keeps your status line and adds nothing.

`pdd-kit uninstall` puts back the `statusLine` setting that was there, or removes the setting if there was none, and changes no other setting. If you changed the status line since setup set it, uninstall keeps your setting. To remove PDD Kit's status line yourself, delete `statusLine` from the settings file.

## See the checklist

Type `/pdd-status` in Droid. The menu lists it as `Show where the verification run stands`. Droid runs `pdd-kit tool progress show --format checklist` in the project folder and replies with its output in a code block:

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

Droid gives a plugin no way to show text without the model, so the model runs the command and repeats what it prints. That costs a model turn, the command may ask for your approval like any shell command, and the model could change the text, though the command tells it not to. If the command fails or prints nothing, the reply is one line that says so.

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Droid, in the project folder.

## Try it

In your project folder, start Droid with `droid`, and ask:

```text
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. Droid can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” Droid can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, Droid can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

## Update

Run the installer again, then start a new session. If you installed the plugin by hand, run these commands instead. `MARKETPLACE_NAME` is `pdd-kit` for GitHub, and `app` for `~/.pdd-kit/app`:

```sh
droid plugin marketplace update MARKETPLACE_NAME
droid plugin update pdd-kit@MARKETPLACE_NAME
```

Then `droid plugin list` still shows the `pdd-kit` plugin.

To keep a removed Droid out, see [Remove PDD Kit from Droid](#remove-pdd-kit-from-droid).

## Remove PDD Kit from Droid

To remove the plugin, run these commands, then restart Droid. If you used the installer, `MARKETPLACE_NAME` is `app`:

```sh
droid plugin uninstall pdd-kit@MARKETPLACE_NAME --scope user
droid plugin marketplace remove MARKETPLACE_NAME
```

Then `droid plugin list` no longer shows the `pdd-kit` plugin. If you added PDD Kit's status line, delete `statusLine` from `~/.factory/settings.json` too, or put back the status line that you had.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Droid again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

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
| `droid mcp list` does not show `pdd-kit` as `connected`. | See [Fix a server that does not start](#fix-a-server-that-does-not-start). |
| `droid plugin marketplace add githubnext/pdd-kit` cannot clone the repository. | Run `gh auth login` and `gh auth setup-git`. |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Droid, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Restart Droid, and run `droid mcp list` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Droid](../../docs/agent-guides/agent-integrations.md#droid) in How each agent integration works.
