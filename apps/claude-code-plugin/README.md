# PDD Kit for Claude Code

Proof-Driven Development Kit (PDD Kit) adds formal verification to Claude Code. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` plugin brings it into Claude Code.

## What you get

- **The PDD Kit skills**: instructions that Claude loads when your request needs them. Describe what you want, and Claude picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Claude uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` MCP server serves it, and Claude Code lists it as `mcp__plugin_pdd-kit_pdd-kit__ast_grep`. An MCP server is a helper program that gives Claude tools.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **Verification progress in the status line**, if you agree: a line under the prompt, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`. See [Show progress in the status line](#show-progress-in-the-status-line).
- **`/pdd-status`**: the checklist of where verification stands, in a pane, without asking Claude. See [See the checklist](#see-the-checklist).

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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Claude Code, with the command that checks it:

   ```text
   Claude Code  installed  claude plugin details pdd-kit@pdd-kit
   ```

   If the row says `not found`, install Claude Code, then run `pdd-kit setup`.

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
