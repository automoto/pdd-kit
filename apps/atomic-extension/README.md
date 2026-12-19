# PDD Kit for Atomic

The PDD Kit extension gives Atomic skills and tools for formal verification. You describe how your code should behave. Atomic turns that into rules you can review, writes proofs, and runs a verifier to check them.

## What you get

- **Skills** are instructions Atomic follows to write a specification (spec), test it against examples, and prove that the code meets it. To run one by name, type `/skill:NAME`.
- **The [`pdd-kit` command](../../docs/getting-started/installation.md#what-you-install)** checks plans and installs proof tools when Atomic first needs them. The extension puts the command and installed tools first on `PATH` in Atomic's shell.
- **`ast_grep`** searches local code by structure. For example, Atomic can find calls to `insert` across line breaks without matching comments. The package adds it as a tool that Atomic calls directly. Its line in the chat shows the pattern and the number of matches.
- **`pldb`** lets Atomic look up published proof techniques in research papers. It's a remote server that uses the Model Context Protocol (MCP). The package declares it for every session.

<details>
<summary>How Atomic shows verification progress</summary>

- **Verification progress on screen**: a status line in Atomic's footer, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`.
  - **Progress bar**: fills across eight equal milestones; the active step counts as half, and `✗` means blocked or failed. On narrow screens it drops the next step, then the bar, before it cuts words. When the run waits on you, such as for your approval, that phrase shows in your theme's warning color and bold. PDD Kit removes its line five seconds after verification finishes. The result stays in `/pdd-status`.
  - **Project renames**: The footer follows the current folder after each tool call. If it asks you to reload, reopen the session in the renamed project folder.
  - **Checklist overlay (`/pdd-status`)**: shows the active and next steps, then each stage (`Set up`, `Plan`, `Prove`, `Ship`). Each step shows a mark and status word (`done`, `now`, `to do`, `stopped`), so color is never the only cue. Your plan's answered questions follow. Use ↑ and ↓ to choose a step or an answer, and Enter to open it: you see the question and your answer, or the step's tries and times, then the messages around it in the chat where it happened. A row with a link to its chat ends with `chat`. In that view, `p` puts its link in your prompt, and Esc goes back. Press Esc or q in the list to close it.
  - **Graph overlay (`/pdd-graph`)**: the same run drawn as a map of its steps, the path it took and each move back, in the same box as the checklist. `g` switches between the two and keeps the step chosen, and Tab shows the next plan when the request has several.
  - **Local record**: both views read `.pdd-kit/state/progress.json`, updated by skills and ignored by git. Progress stays local to your machine, and CI's trust gate decides what is proven. Run `pdd-kit tool progress show --format checklist --links` to print it in a shell, and `pdd-kit tool progress open <number>` to print one part of the chat.

</details>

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

- [Atomic](https://github.com/bastani-inc/atomic) 0.12.11 or later. To check, run `atomic --version`.
- Node.js 24.20 or later. To check, run `node --version`.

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

   Look for Atomic in the installer summary. If it's missing, check that `atomic` is on your `PATH`, then run `pdd-kit setup`.

2. Start a new Atomic session.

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

2. Install the package. Replace `PDD_KIT_DIR` with PDD Kit's folder, such as `~/.pdd-kit/app`:

   ```bash
   atomic install PDD_KIT_DIR/apps/atomic-extension
   ```

   Atomic loads the package from that folder, with no copy and no build.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

1. Run `atomic list`. It includes the package's folder, such as `~/.pdd-kit/app/apps/atomic-extension`.
2. Start `atomic` in a project, and type `!pdd-kit help`. The `!` runs a shell command, and `pdd-kit` prints its usage.
3. Type `/skill:pdd-`. The completions show the PDD Kit skills.
4. Run `/mcp`. The list includes `pldb`.

## Try it

In your project folder, start Atomic with `atomic`, and ask:

```text
Prove that inserting an item never makes the cache exceed its capacity.
```

Use your own function and rule, or describe the behavior in plain language.

A cache that discards every new item still satisfies that rule. A verifier can prove the capacity limit without checking whether the cache stores anything. Atomic can ask what should happen when the cache is full. You might say, “Remove the least recently used item and store the new one.” Atomic can then add that rule to the spec.

For a task that needs a plan, start at `plans/__plan__.md` and check the rules for each operation. When the plan says `Status: ready to prove` and you agree, say “Prove the plan.” For one small, pure function, Atomic can work without a separate plan.

The report shows what the verifier checked, what tests covered, and what the proof assumes. See [the verification walkthrough](../../docs/getting-started/demos.md#what-you-see) for the review steps, build and CI changes, and what **pass**, **blocked**, or **fail** means.

## Update

Atomic reads the package from PDD Kit's folder. Run the installer again. In an open session, run `/reload`.

Then `atomic list` still shows the package's folder.

To keep a removed Atomic out, see [Remove PDD Kit from Atomic](#remove-pdd-kit-from-atomic).

## Remove PDD Kit from Atomic

To remove the package, run this command with the folder that `atomic list` shows, then start a new session:

```bash
atomic remove ~/.pdd-kit/app/apps/atomic-extension
```

If the package is not installed, the command prints `No matching package found`.

Then `atomic list` no longer shows the package's folder.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Atomic again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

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
| `!pdd-kit help` says that the command is not found. | The package puts `pdd-kit` on the shell's `PATH` when a session starts. Start a new session. |
| A PDD Kit skill comes from somewhere else. | When `~/.agents/skills/NAME/SKILL.md` exists, Atomic loads that copy of skill `NAME`. To use this package's skill, remove that copy. |

## For contributors

See [Atomic](../../docs/agent-guides/agent-integrations.md#atomic) in How each agent integration works.
