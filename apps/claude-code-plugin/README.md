# PDD Kit for Claude Code

The `pdd-kit` plugin gives Claude Code skills and tools for formal verification. You describe how your code should behave. Claude turns that into rules you can review, writes proofs, and runs a verifier to check them.

## What you get

- **Skills** are instructions Claude follows to write a specification (spec), test it against examples, and prove that the code meets it.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when Claude first needs them.
- **`ast_grep`** searches local code by structure. For example, Claude can find calls to `insert` across line breaks without matching comments. The local `pdd-kit` server provides this tool through the Model Context Protocol (MCP). Claude Code lists it as `mcp__plugin_pdd-kit_pdd-kit__ast_grep`.
- **`pldb`** is a remote MCP server that lets Claude look up published proof techniques in research papers.
- **Verification progress in the status line**, if you agree: a line under the prompt, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`. See [Show progress in the status line](#show-progress-in-the-status-line).
- **`/pdd-status`** opens the [verification checklist](#see-the-checklist) without asking Claude.
- **`/pdd-graph`** shows the same run as a map of its steps and each move back, in the same pane. `/pdd-graph flow` draws it as a flow chart.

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

- Claude Code.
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

   Look for Claude Code in the installer summary. If it's missing, check that `claude` is on your `PATH`, then run `pdd-kit setup`.

2. Restart Claude Code: quit it, then run `claude` again.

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
     claude plugin marketplace add githubnext/pdd-kit
     claude plugin install pdd-kit@pdd-kit
     ```

     If the clone fails because GitHub needs your sign-in, run `gh auth login` and `gh auth setup-git`, then try again.

   - **From PDD Kit's folder**, `~/.pdd-kit/app`, or a checkout. Replace `PDD_KIT_DIR` with its path:

     ```sh
     claude plugin marketplace add PDD_KIT_DIR
     claude plugin install pdd-kit@pdd-kit
     ```

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

1. Run `claude plugin details pdd-kit@pdd-kit`. It lists the PDD Kit skills and two MCP servers, `pdd-kit` and `pldb`.
2. In your project folder, run `claude mcp list`. `plugin:pdd-kit:pldb` and `plugin:pdd-kit:pdd-kit` both show `✔ Connected`. If Claude Code has not opened this folder, run `claude` there once, and trust the folder.

## Show progress in the status line

Setup offers to set Claude Code's status line to PDD Kit's, which shows where verification stands in your project. It asks in a terminal. The installer runs setup without one, so after an install run:

```bash
pdd-kit setup --agents claude
```

Answer `y`. To add it without the question, run `pdd-kit setup --agents claude --status-line yes`. If you answer no, setup doesn't ask again.

Setup changes only `statusLine` in `~/.claude/settings.json`, or in `$CLAUDE_CONFIG_DIR/settings.json` if you set it:

```json
"statusLine": {
  "type": "command",
  "command": "'/Users/you/.local/bin/pdd-kit' tool progress status-line claude",
  "padding": 0,
  "refreshInterval": 5
}
```

Setup manages one of these files: once it set the status line in one profile, it leaves the others as they are and says why.

Claude Code runs the command every 5 seconds, and after each message. PDD Kit shows nothing if the project has no run. It hides the completed bar on the first refresh at least five seconds after verification finishes. Claude Code shows the status line only in a folder that you trust.

If you already have a status line, it keeps showing, above PDD Kit's line. Setup keeps its `padding`, and its `refreshInterval` if it is shorter. Setup saves your command in `~/.pdd-kit/statusline/claude.json`, and PDD Kit's command runs it first. Only you can read the saved command, and setup never prints it. On Windows, setup keeps your status line and adds nothing.

On Windows, Claude Code runs the status line with Git Bash, or with PowerShell when Git Bash is missing. Setup writes the command so that both read it: a path from `~`, with forward slashes and no quotes, such as `~/AppData/Local/pdd-kit/bin/pdd-kit.cmd tool progress status-line claude`. If the `pdd-kit` command is in a folder that no such path can name, setup changes nothing and says why.

`pdd-kit uninstall` puts back the `statusLine` setting that was there, or removes the setting if there was none, and changes no other setting. If you changed the status line since setup set it, uninstall keeps your setting. To remove PDD Kit's status line yourself, delete `statusLine` from the settings file.

## See the checklist

Type `/pdd-status` in Claude Code. A pane opens with the checklist of the run in this project: what is happening now and next, then each stage and its steps.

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

The pane scrolls with the arrow keys and Page Up and Page Down, and Esc closes it. Claude doesn't see it, and no model turn runs. With `claude -p "/pdd-status"`, the checklist prints as text instead.

- `/pdd-status links` numbers each step and answer that opens part of the chat.
- `/pdd-status 3` shows what number 3 opens: what happened at that step, and the chat around it.

`/pdd-status` comes from a mod, code that the plugin loads into Claude Code, checked with Claude Code 2.1.346. Claude Code doesn't load mods with `--safe-mode`, `--bare` or `disableAllHooks`, or when your organization allows only managed mods. Then `/pdd-status` doesn't exist, and you can run `pdd-kit tool progress show --format checklist` in a terminal instead. A `/pdd-status` that you type while Claude is working waits for the turn to end. On Windows, `/pdd-status` isn't tested yet.

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Claude Code, in the project folder.

## Try it

In your project folder, start Claude Code with `claude`, and ask:

```text
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. Claude can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” Claude can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, Claude can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

## Update

Run the installer again, then start a new session. If you installed the plugin by hand from GitHub, run these commands instead:

```sh
claude plugin marketplace update pdd-kit
claude plugin update pdd-kit@pdd-kit
```

Then `claude mcp list` still shows the `plugin:pdd-kit` servers.

To keep a removed Claude Code out, see [Remove PDD Kit from Claude Code](#remove-pdd-kit-from-claude-code).

## Remove PDD Kit from Claude Code

To remove the plugin, run these commands, then restart Claude Code:

```sh
claude plugin uninstall pdd-kit@pdd-kit
claude plugin marketplace remove pdd-kit
```

Then `claude mcp list` no longer shows the `plugin:pdd-kit` servers. If you added PDD Kit's status line, delete `statusLine` from `~/.claude/settings.json` too, or put back the status line that you had.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Claude Code again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

```bash
pdd-kit setup --agents codex,copilot
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents codex,copilot
```

On Windows, run the installer in PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents codex,copilot
```

To remove PDD Kit everywhere, run `pdd-kit uninstall`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| `plugin:pdd-kit:pdd-kit` shows `✘ Failed to connect`. | See [Fix a server that does not start](#fix-a-server-that-does-not-start). |
| `claude plugin marketplace add githubnext/pdd-kit` cannot clone the repository. | Run `gh auth login` and `gh auth setup-git`. Without a GitHub SSH key, also set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1`. |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Claude Code, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Restart Claude Code, and run `claude mcp list` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Claude Code](../../docs/agent-guides/agent-integrations.md#claude-code) in How each agent integration works.
