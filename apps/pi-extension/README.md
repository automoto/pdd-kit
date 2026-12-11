# PDD Kit for Pi

Proof-Driven Development Kit (PDD Kit) adds formal verification to Pi. You ask for a proof in plain words, and PDD Kit reports what is [proven](../../docs/reference/glossary.md#proven), [tested](../../docs/reference/glossary.md#tested) and [trusted](../../docs/reference/glossary.md#trusted). This Pi package brings it into Pi. The package adds everything in the next list.

## What you get

- **The PDD Kit [skills](../../docs/reference/glossary.md#skill)**: instructions that Pi loads when your request needs them. Describe what you want, and Pi picks the skill. To run one by name, type `/skill:NAME`.
- **`ast_grep`**: code search by syntax tree, in 62 languages. Pi uses it to find code. Ask for it, for example: "Use ast_grep to list every function in src/." The package adds it as a tool that Pi calls directly. Its line in the chat shows the pattern and the number of matches.
- **`pldb`**: an [MCP server](../../docs/reference/glossary.md#mcp-server), a helper program that gives Pi tools, that searches programming-language research papers. The skills use it to find published proof methods, and you can ask for it too. The package adds it in every session.
- **The `pdd-kit` command in Pi's shell**, with PDD Kit's proof tools such as Verus, first on its `PATH`.
- **Verification progress on screen**: a status line in Pi's footer, such as `⊢ PDD refunds ▓▓▓▓░░░░░░░░ 31% · Reviewers are checking the contracts (try 2 of 5) · Next: write the plan`.
  - **Progress bar**: fills across eight equal milestones; the active step counts as half, and `✗` means blocked or failed. On narrow screens it drops the next step, then the bar, before it cuts words. When the run waits on you, such as for your approval, that phrase shows in your theme's warning color and bold.
  - **Checklist overlay (`/pdd-status`)**: shows the active and next steps, then each stage (`Set up`, `Plan`, `Prove`, `Ship`). Each step shows a mark and status word (`done`, `now`, `to do`, `stopped`), so color is never the only cue. Press Esc or q to close it.
  - **Local record**: both views read `.pdd-kit/state/progress.json`, updated by skills and ignored by git. Progress stays local to your machine, and CI's trust gate decides what is proven. Run `pdd-kit tool progress show --format checklist` to print it in a shell.

<details>
<summary>What each skill does</summary>

| Skill | What it does |
| --- | --- |
| `pdd-kit-manual` | Reads your request and picks the path: a plan, or quick work on one small function. |
| `pdd-plan` | Writes the [spec](../../docs/reference/glossary.md#spec), and two [reviewers](../../docs/reference/glossary.md#reviewers-and-adversaries) check it. |
| `pdd-prove` | Proves the code, and two [adversaries](../../docs/reference/glossary.md#reviewers-and-adversaries) test for what the proof can't show. |
| `pdd-ship` | Adds the proof to your build and CI. |
| `pdd-setup` | Installs a [proof backend](../../docs/reference/glossary.md#proof-backend). |
| `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla` | The rules of each proof backend: Rust, TypeScript, C, C#, and protocols and state machines. |
| `lean4`, `lean-proof`, `lean-mwe` | Help with the Lean proofs that LemmaScript writes. |
| `fstar-coder`, `fstarverifier`, `krmlextraction`, `pal-proving`, `proofdebugging`, `smtprofiling`, `specreview` | Help with Pulse proofs for C and C#. |
| `pl-research`, `create-plan-artifact`, `pdd-voice` | Search `pldb`, write the readable plan, and keep the writing plain. |

</details>

## Requirements

- [Pi](https://pi.dev) 1.8.0 or later. To check, run `pi --version`. To update Pi, run `pi update`.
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

   The installer runs [setup](../../docs/reference/glossary.md#setup), which adds PDD Kit to each agent that it finds. Its table has a row for Pi, with the command that checks it:

   ```text
   Pi           installed  pi list
   ```

   If the row says `not found`, install Pi, then run `pdd-kit setup`.

2. Start a new Pi session.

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
   pi install PDD_KIT_DIR/apps/pi-extension
   ```

   Pi loads the package from that folder, with no copy and no build.

</details>

To install from a Git clone of PDD Kit instead, see [Install from a checkout](../../docs/getting-started/installation.md#install-from-a-checkout).

## Check that it works

1. Run `pi list`. It includes the package's folder, such as `~/.pdd-kit/app/apps/pi-extension`.
2. Start `pi` in a project, and type `!pdd-kit help`. The `!` runs a shell command, and `pdd-kit` prints its usage.
3. Type `/skill:pdd-`. The completions show the PDD Kit skills.
4. Run `/mcp`. The list includes `pldb`.

## Try it

In your project folder, start Pi with `pi`, and ask:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
```

Use your own function, and the behavior that must always hold. The chat ends with a report: **pass**, **blocked** or **fail**. Only a pass is a proof.

<details>
<summary>What happens after you ask</summary>

PDD Kit proves Rust with Verus, TypeScript with LemmaScript, and C and C# with Pulse. It checks protocols and state machines with a TLA+ model. Name the function in your own words, or as `FILE::FUNCTION`.

These words are in the plan and the report:

- **[Spec](../../docs/reference/glossary.md#spec)**: what the code must do, as contracts that the [proof tool](../../docs/reference/glossary.md#proof-tool) checks. The proof tool is the checker that a [proof backend](../../docs/reference/glossary.md#proof-backend) installs.
- **[Proven](../../docs/reference/glossary.md#proven)**: the proof checker ran and passed.
- **[Tested](../../docs/reference/glossary.md#tested)**: tests check it, but it is not proven.
- **[Trusted](../../docs/reference/glossary.md#trusted)**: assumed without proof, with its reason written next to it.

For your request, PDD Kit does these steps:

1. It asks what the code and tests do not settle. Answer in the chat.
2. It writes a [plan](../../docs/reference/glossary.md#plan) in `.pdd-kit/plans/SLUG/`: the [spec](../../docs/reference/glossary.md#spec), and [SPOTs](../../docs/reference/glossary.md#spot), small examples that the spec must allow or reject. `SLUG` is the plan folder's name, which the agent chooses and reports. Two reviewers check the plan.
3. You read the plan. To approve it, say "Prove the plan" in the chat. The agent keeps the `Status:` line at the top of `decisions.md` in the plan folder, so do not edit it.
4. It installs the [proof tool](../../docs/reference/glossary.md#proof-tool) that it needs, and proves the code.
5. Two adversaries test for what the proof can't show, such as a spec that doesn't match what you meant.
6. It adds the proof check to your build and CI. The report says how they now check the proof.

For one small, pure function, it skips the plan.

The report starts with the outcome. A **pass** means that each part is proven, attacked and in your build. A **blocked** report names what stops the proof, and a **fail** report names what is still open. Then the report marks each claim as [proven](../../docs/reference/glossary.md#proven), [tested](../../docs/reference/glossary.md#tested) or [trusted](../../docs/reference/glossary.md#trusted). After a **blocked** report, fix the blocker that it names, then ask again. After a **fail** report, read what is still open, then ask the agent to keep working on it.

</details>

## Update

Pi reads the package from PDD Kit's folder. Run the installer again. In an open session, run `/reload`.

Then `pi list` still shows the package's folder.

To keep a removed Pi out, see [Remove PDD Kit from Pi](#remove-pdd-kit-from-pi).

## Remove PDD Kit from Pi

To remove the package, run this command with the folder that `pi list` shows, then start a new session:

```bash
pi remove ~/.pdd-kit/app/apps/pi-extension
```

If the package is not installed, the command prints `No matching package found`.

Then `pi list` no longer shows the package's folder.

PDD Kit stays for your other agents. The next installer or `pdd-kit setup` run adds it to Pi again, unless you name the agents that you want. `pdd-kit setup --help` lists them.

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
| A PDD Kit skill comes from somewhere else. | When `~/.agents/skills/NAME/SKILL.md` exists, Pi loads that copy of skill `NAME`. To use this package's skill, remove that copy. |
| `/mcp` does not list `pldb`. | Pi connects MCP servers from version 1.8.0. Run `pi --version`. If it is older, run `pi update`. Then start a new session. |

## For contributors

See [Pi](../../docs/agent-guides/agent-integrations.md#pi) in How each agent integration works.
