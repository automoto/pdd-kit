# PDD Kit for Amp

Proof-Driven Development Kit (PDD Kit) adds formal verification to Amp. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` plugin brings it into the Amp CLI.

## What you get

- **The PDD Kit skills**: instructions that Amp loads when your request needs them. Describe what you want, and Amp picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Amp uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The plugin adds it as Amp's own tool. It searches the folder where you run Amp.
- **`pldb`**: an MCP server, a helper program that gives Amp tools, that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **Verification progress on screen**: one item in Amp's status line, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`.
  - **When it changes**: when a thread starts, after each tool and each turn, and within a second of any change to the record.
  - **What it reads**: `.pdd-kit/state/progress.json` in the folder Amp has open, the record that the skills update and git ignores. The item disappears five seconds after verification finishes. Progress stays on your machine, and CI's trust gate decides what is proven.
  - **Project renames**: If the progress line asks you to reload after a rename, reopen the session in the new project folder.
  - **An experimental Amp feature**: the item uses Amp's status items, which Amp marks experimental. If your Amp has none, the plugin works the same without it.
  - **The whole checklist**: press `Ctrl+O` to open Amp's command palette, type `pdd-status`, and choose **PDD Kit: pdd-status**. A dialog shows the same checklist as `pdd-kit tool progress show --format checklist`: what is happening now and next, then each step of your plan under its stage, with its status. It runs no model turn. Choose **Close** when you are done. Without a progress record, it says that no verification is in progress. Amp's CLI has no slash commands for plugins, so use the palette.
  - **In a shell**: `pdd-kit tool progress show --format checklist --links` also lists your plan's answered questions, and numbers each step and answer. Amp keeps its chats online, so `pdd-kit tool progress open <number>` shows an Amp step's card, its time and the command that reopens its thread, not the messages. To keep the full panel open beside Amp, run `pdd-kit tool progress watch` in a terminal pane of its own.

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

- The Amp CLI, signed in.
- Node.js 24.20 or later, for the installer. To check, run `node --version`.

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

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Amp, with the command that checks it:

   ```text
   Amp          installed  amp plugins list
   ```

   If the row says `not found`, install Amp, then run `pdd-kit setup`.

2. In Amp, run **thread: reload configuration** from the command palette.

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

2. Link the plugin folder into Amp's plugins folder. Replace `PDD_KIT_DIR` with the full path of PDD Kit's folder, such as `/home/you/.pdd-kit/app`:

   ```sh
   mkdir -p ~/.config/amp/plugins
   ln -s PDD_KIT_DIR/apps/amp-plugin/.plugin-root ~/.config/amp/plugins/pdd-kit
   ```

   With `XDG_CONFIG_HOME` set, use `$XDG_CONFIG_HOME/amp/plugins`. On Windows, create a directory junction at `%USERPROFILE%\.config\amp\plugins\pdd-kit`.

3. Add `pldb`: `amp mcp add pldb https://pldb.kirancodes.me/mcp`.
4. In Amp, run **thread: reload configuration**.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

Run `amp plugins list`. It shows `pdd-kit` with the tool `ast_grep`.

## Try it

In your project folder, start Amp with `amp`, and ask:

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

The plugin is a link to PDD Kit's folder. Run the installer again, then run **thread: reload configuration** in Amp.

Then `amp plugins list` still shows `pdd-kit`.

To keep a removed Amp out, see [Remove PDD Kit from Amp](#remove-pdd-kit-from-amp).

## Remove PDD Kit from Amp

To remove the plugin, remove its link, which keeps PDD Kit's folder. Then run **thread: reload configuration** in Amp:

```sh
rm ~/.config/amp/plugins/pdd-kit
```

If you added `pldb` only for PDD Kit, also run `amp mcp remove pldb`.

Then `amp plugins list` no longer shows `pdd-kit`.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Amp again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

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
| The status line shows no PDD Kit progress. | The item shows only in a project with a progress record: run `pdd-kit tool progress show` in your project folder to check. If the run is still active, run **thread: reload configuration** in Amp. |
| `amp plugins list` does not show `pdd-kit`. | Sign in to Amp. If `~/.config/amp/plugins/pdd-kit` is missing, run `pdd-kit setup`. Then run **thread: reload configuration**. |

## For contributors

See [Amp](../../docs/agent-guides/agent-integrations.md#amp) in How each agent integration works.
