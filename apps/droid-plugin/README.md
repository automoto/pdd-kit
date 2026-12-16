# PDD Kit for Droid

Proof-Driven Development Kit (PDD Kit) adds formal verification to Droid. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` plugin brings it into Factory's Droid CLI.

## What you get

- **The PDD Kit skills**: instructions that Droid loads when your request needs them. Describe what you want, and Droid picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Droid uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` MCP server serves it. An MCP server is a helper program that gives Droid tools.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **Verification progress in the status line**, if you agree: a line under the prompt, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`. See [Show progress in the status line](#show-progress-in-the-status-line).
- **`/pdd-status`**: Droid shows the checklist of where verification stands. See [See the checklist](#see-the-checklist).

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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Droid, with the command that checks it:

   ```text
   Droid        installed  droid plugin list
   ```

   If the row says `not found`, install Droid, then run `pdd-kit setup`. A later run says `updated`.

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
