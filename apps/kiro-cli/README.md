# PDD Kit for Kiro CLI

Proof-Driven Development Kit (PDD Kit) adds formal verification to Kiro CLI. You ask for a proof in plain words, and PDD Kit reports what is proven, tested and trusted. The `pdd-kit` power (Kiro's word for a plugin) brings it into Kiro CLI. Kiro turns it on when you use a word such as "prove" or "verify".

## What you get

- **The PDD Kit skills**: instructions that Kiro loads when your request needs them. Describe what you want, and Kiro picks the skill.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Kiro uses it to find code. Ask for it, for example: "Use ast_grep to list every function in /home/you/project/src." The `pdd-kit` MCP server serves it. An MCP server is a helper program that gives Kiro tools. Give `ast_grep` full paths, such as `/home/you/project/src`, because Kiro does not tell it your project folder.
- **`pldb`**: an MCP server that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too.
- **Progress in the chat only**: Kiro CLI has no status line, and a hook's output reaches only the agent, so PDD Kit's progress shows only in the agent's replies, and in `/pdd-status`. See [See the checklist](#see-the-checklist).

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the spec, and two reviewers check it. |
| `pdd-prove` | Proves the code, and two adversaries test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a proof backend. |
| `pdd-status` | Shows the checklist of where verification stands, when you run `/pdd-status`. |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with the Lean proofs that LemmaScript writes. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- Kiro CLI, on macOS or Linux. Setup does not install the power on Windows.
- Node.js 24.20 or later, in a `PATH` folder given as an absolute path, such as `/usr/local/bin`. To check, run `node --version`.

## Install

1. Run the PDD Kit installer. On macOS and Linux, run:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
   ```

   If the download fails with a `404` error, use the command in [Install with your GitHub sign-in](../../docs/getting-started/installation.md#install-with-your-github-sign-in). It takes the same options.

   The installer runs setup, which adds PDD Kit to each agent that it finds. Its table has a row for Kiro CLI, with the command that checks it:

   ```text
   Kiro CLI     installed  ls ~/.kiro/powers/installed/pdd-kit
   ```

   If the row says `not found`, install Kiro CLI, then run `pdd-kit setup`.

2. Start a new Kiro CLI chat.

<details>
<summary>Install by hand</summary>

1. Run the installer with `--minimal`, which adds PDD Kit to no agent:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --minimal
   ```

2. Install the power. Replace `PDD_KIT_DIR` with PDD Kit's folder, such as `~/.pdd-kit/app`:

   ```sh
   kiro-cli powers install PDD_KIT_DIR/apps/kiro-cli/.plugin-root
   ```

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

Start `kiro-cli chat`, and run `/powers`. The list shows `pdd-kit`.

## Try it

In your project folder, start Kiro CLI with `kiro-cli chat`, and ask:

```text
Prove that /home/you/project/src/cache.rs::insert keeps the capacity bound.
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

## See the checklist

Type `/pdd-status` in Kiro CLI. The model runs `pdd-kit tool progress show --format checklist` in the project folder and replies with its output in a code block:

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

Kiro CLI gives a plugin no way to show text without the model, so the model runs the command and repeats what it prints. That costs a model turn, the command may ask for your approval like any shell command, and the model could change the text, though the command tells it not to. If the command fails or prints nothing, the reply is one line that says so. Kiro has no setting that keeps the model from starting the skill on its own, so its description tells the model to use it only when you ask.

For the full panel, which follows the run while it goes on and opens each step's chat, run `pdd-kit tool progress watch` in a second terminal beside Kiro CLI, in the project folder.

## Update

Run the installer again, then start a new chat. After a hand install, run the same `kiro-cli powers install` command again.

Then `/powers` in a new chat still shows `pdd-kit`.

To keep a removed Kiro CLI out, see [Remove PDD Kit from Kiro CLI](#remove-pdd-kit-from-kiro-cli).

## Remove PDD Kit from Kiro CLI

To remove the power, run this command, then start a new chat:

```sh
kiro-cli powers uninstall pdd-kit
```

Then `/powers` in a new chat no longer shows `pdd-kit`.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Kiro CLI again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

```bash
pdd-kit setup --agents claude,codex
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex
```

To remove PDD Kit everywhere, run `pdd-kit uninstall`.

## Fix common problems

| Problem | Fix |
| --- | --- |
| `ast_grep` cannot find a file that you named. | Give a full path, such as `/home/you/project/src`. |
| Kiro does not use PDD Kit. | Use a word such as "prove" or "verify" in your request. Run `/powers` to check that `pdd-kit` is installed. |
| The `pdd-kit` server does not start. | See [Fix a server that does not start](#fix-a-server-that-does-not-start). |

### Fix a server that does not start

<details>
<summary>Steps</summary>

1. In the shell where you start Kiro CLI, run `pdd-kit --version`. If it is not found, add `~/.local/bin` to your `PATH`. Run the command for your shell, then open a new terminal:

   ```bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc    # zsh
   fish_add_path ~/.local/bin                                 # fish
   ```

   On Windows, the installer adds `%LOCALAPPDATA%\pdd-kit\bin` to your `PATH`. Open a new terminal.
2. Run `node --version`. You need 24.20 or later. Your `PATH` must name Node.js's folder from the root, such as `/usr/local/bin`. A relative entry such as `.` does not count. On Windows, write the entry without quotes.
3. Start a new Kiro CLI chat, and run `/powers` again.
4. If both commands work and the server still fails, open an issue with their output. See [Support](../../SUPPORT.md).

</details>

## For contributors

See [Kiro CLI](../../docs/agent-guides/agent-integrations.md#kiro-cli) in How each agent integration works.
