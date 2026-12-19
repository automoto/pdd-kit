# PDD Kit for Kiro CLI

The `pdd-kit` power gives Kiro CLI skills and tools for formal verification. You describe how your code should behave. Kiro turns that into rules you can review, writes proofs, and runs a verifier to check them.

A power is Kiro's name for a plugin. Kiro activates it when you use a word such as “prove” or “verify”.

## What you get

- **Skills** are instructions Kiro follows to write a specification (spec), test it against examples, and prove that the code meets it.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when Kiro first needs them.
- **`ast_grep`** searches local code by structure. For example, Kiro can find calls to `insert` across line breaks without matching comments. The local `pdd-kit` server provides this tool through the Model Context Protocol (MCP). Give `ast_grep` full paths, such as `/home/you/project/src`, because Kiro does not tell it your project folder.
- **`pldb`** is a remote MCP server that lets Kiro look up published proof techniques in research papers.
- **Progress** appears in Kiro's replies and the [verification checklist](#see-the-checklist) you open with `/pdd-status`. Kiro CLI has no status line.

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
| `pdd-graph` | Shows the run as a graph of its steps, when you run `/pdd-graph`. |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with native Lean projects and the Lean proofs that LemmaScript generates. |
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

   On macOS or Linux, look for Kiro CLI in the installer summary. If it's missing, check that `kiro-cli` is on your `PATH`, then run `pdd-kit setup`.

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
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. Kiro can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” Kiro can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, Kiro can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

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
