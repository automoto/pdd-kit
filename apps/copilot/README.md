# PDD Kit for Copilot CLI

Proof-Driven Development Kit (PDD Kit) adds formal verification to Copilot CLI. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` plugin brings it into GitHub Copilot CLI.

## What you get

- **The PDD Kit skills**: instructions that Copilot loads when your request needs them. Describe what you want, and Copilot picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Copilot uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The `pdd-kit` MCP server serves it. An MCP server is a helper program that gives Copilot tools.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **`/pdd-status`**: the checklist of where verification stands. See [See the checklist](#see-the-checklist).
- **The proof tools**, such as Verus: start Copilot from a shell where you ran `eval "$(pdd-kit tool env)"`, and the commands that Copilot runs find them.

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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Copilot CLI, with the command that checks it:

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

## See the progress

While PDD Kit works on a plan, Copilot CLI can show where it stands in two places. Both show only in a project where a plan or a quick check is under way.

- **In the chat.** After a tool call, if the step has changed, the plugin adds one line. A step shows once in each session. This needs no setup:

  ```text
  ● ⊢ PDD refunds 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan
  ```

- **In the status line under the prompt.** It refreshes every 5 seconds, in color. The bar disappears on the first refresh at least five seconds after verification finishes. The messages in chat stay. `pdd-kit setup` offers it after it installs the plugin, and adds it only after you say yes:

  ```text
  Show PDD Kit's verification progress in Copilot CLI's status line? Setup sets statusLine in ~/.copilot/settings.json. [y/N]
  ```

  Setup asks only in a terminal. In a script, pass `--status-line yes` or `--status-line no`. Without a terminal or the option, as when the installer runs setup, it changes nothing and says how to add the line. Setup remembers a no and doesn't ask again, but `pdd-kit setup --status-line yes` still adds the line. To see the change first, add `--dry-run`.

  Setup changes only the `statusLine` setting in `$COPILOT_HOME/settings.json`, or `~/.copilot/settings.json` without `COPILOT_HOME`:

  ```json
  "statusLine": { "type": "command", "command": "'/home/you/.local/bin/pdd-kit' tool progress status-line copilot", "refreshInterval": 5 }
  ```

  If you already have a status line, its output still shows, above PDD Kit's line. Setup saves its command in `~/.pdd-kit/statusline/copilot.json`, which only you can read, and never prints it. On Windows, setup keeps your status line as it is and adds nothing. Copilot CLI shows the status line only while `footer.showCustom` is on, as it is unless you turned it off.

To turn them off:

- **The status line:** run `/settings unset statusLine` in Copilot CLI, or remove `statusLine` from the settings file. `pdd-kit uninstall` puts back the status line that you had before setup.
- **The line in the chat:** Copilot CLI has no setting that turns off one plugin's hook. To turn off hooks in one project, add `"disableAllHooks": true` to the project's `.github/copilot/settings.local.json`. This also stops the project's other hooks and your own hooks there. Copilot CLI reads this file only in a folder that you trust.

## See the checklist

How you see the checklist of the run in this project depends on whether Copilot CLI's experimental features are on.

- **With experimental features on** (`copilot --experimental`, or `/settings experimental on`): type `/pdd-status`. The plugin's extension prints the checklist in the chat, without asking the model. The first time, Copilot asks whether to launch the extension `plugin:pdd-kit:pdd-status`; choose **Yes, and always allow** to skip the question next time in this project. Then a list offers each step and answer that opens part of the chat. Pick one to see what happened there, or press Esc. If your choice changed while the list was open, run `/pdd-status` again and pick from the new list. `/pdd-status links` numbers the rows, and `/pdd-status 3` opens the current number 3 directly.
- **Without them:** type `/pdd-kit:pdd-status`. Copilot names a plugin's skill after the plugin. The model runs `pdd-kit tool progress show --format checklist` in the project folder and replies with its output in a code block. Add `links` or a number as above. This costs a model turn, the command may ask for your approval like any shell command, and the model could change the text, though the skill tells it not to. The model doesn't start this skill on its own.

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

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Copilot CLI, in the project folder.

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
