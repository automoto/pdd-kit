<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.webp" />
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/assets/hero-light.webp" />
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.gif" />
    <img src=".github/assets/hero-light.gif" alt="An animation in an app window titled src/cache.rs, floating on a soft pastel background. A promise types out: insert never grows the cache past its capacity. Beside it is a grid of squares, one for each input. Tests check 6 inputs and turn those squares green. Then the proof sweeps across the whole grid, turning the squares green, and catches one in red: len() = capacity + 1. Your agent fixes the code, the red square turns green, and the proof reads proved for every input." width="100%" />
  </picture>
</p>

<p align="center">
  <strong>Building trust in the code that your agents wrote</strong>
</p>

<p align="center">
  Atomic · Pi · Claude Code · Codex · Copilot CLI · Gemini CLI · OpenCode · Droid · Amp · Kiro CLI
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#try-it">Try it</a> · <a href="#fix-common-problems">Fix common problems</a> · <a href="#how-it-works">How it works</a> · <a href="docs/reference/glossary.md">Glossary</a>
</p>

# PDD Kit

Proof-Driven Development Kit (PDD Kit) adds formal verification to the coding agent you already use. It plans a [spec](docs/reference/glossary.md#spec) with you, proves your code against it, and reports what is [proved, tested and trusted](#ship-it-and-report-honestly).

**It plugs into your agent.** One installer adds PDD Kit to each agent it finds. Every agent gets the same [skills](docs/reference/glossary.md#skill), the [`pdd-kit` command](docs/reference/glossary.md#pdd-kit-command) and the [`ast_grep`](docs/reference/glossary.md#ast_grep) code-search tool. You work in your agent, with no separate app.

## What it does

### Plan a spec with you

Ask in plain words: "Prove that `src/cache.rs::insert` keeps the capacity bound." PDD Kit reads the code, tests and history. It asks you only what they do not settle. Then it writes the spec on your code, or in a [model](docs/reference/glossary.md#model), with SPOTs: small concrete behaviors that the spec must imply. Two independent [reviewers](docs/reference/glossary.md#reviewers-and-adversaries) check the spec before you approve the plan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-plan-dark.webp" />
    <img src=".github/assets/feature-plan-light.webp" alt="A conversation. lavaman131 asks: Prove that src/cache.rs::insert keeps the capacity bound. pdd-plan replies: The code and tests don't say which entry goes when the cache is full, and offers two choices, The oldest, which is selected, and The least recently used. Below: spec, contracts and SPOTs, 2 reviewers passed, and an Approve button. Caption: You approve the spec first. PDD Kit reads the code, tests and history, and asks only what they don't settle." width="600" />
  </picture>
</p>

### Prove the code

PDD Kit proves the code [in place](docs/reference/glossary.md#in-place) when the language's [proof tool](docs/reference/glossary.md#proof-tool) accepts it. Verus proves Rust, LemmaScript proves TypeScript, and Pulse proves C and C#. TLA+ checks a model of each protocol and state machine, and tests tie the model to your code. Other code, such as Python, stays a [trusted](#ship-it-and-report-honestly) boundary: tests check it, but no proof covers it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-prove-dark.webp" />
    <img src=".github/assets/feature-prove-light.webp" alt="Two grids of 72 squares, one square per input. Tests, 6 of 72 inputs: six squares are green, the rest were never checked, and the bug at len = capacity slips past. Proof, all 72: 71 squares are green and the same bug is caught in red. Caption: Tests check some inputs. A proof checks the property for every input the spec covers, so the case nobody thought of is caught too." width="600" />
  </picture>
</p>

### Act on what fails

Once the proof passes, two adversaries, separate agents on other model families, try to break it. They report a failing test or counterexample, and your agent fixes the code or the proof, never the spec. The proof stands when both fail to break it in the same round. Your agent starts them as sub-agents or in separate sessions, or asks you to start one. Without them, the report says that nobody attacked the proof.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-fail-dark.webp" />
    <img src=".github/assets/feature-fail-light.webp" alt="A timeline of four steps. Proof passed, round 1: the proof checker ran and passed. An adversary from another model family: Counterexample: the proof trusts that the clock never goes back. When it does, evict removes the newest entry, marked found one. Your agent: Fixed the code: entries are ordered by an insertion counter, not the clock. The spec stays put, marked prove again. Round 2, both adversaries: Neither could break it, so the proof stands, marked stands. Caption: Whatever breaks goes back to your agent. It fixes the code or the proof, never the spec. The proof stands when both adversaries fail in the same round." width="600" />
  </picture>
</p>

### Ship it, and report honestly

`pdd-ship` adds the proof to your build and CI, so a change that breaks the proof fails CI. The report marks each claim with one of these words:

| Mark | What it means for you |
| --- | --- |
| **Proved** | The proof tool ran and passed. The claim holds for every input that the spec covers. |
| **Tested** | Tests passed for the inputs that they check. Other inputs are not checked. |
| **Trusted** | Assumed without a proof, such as a library or the operating system. A `// TRUSTED:` comment above it in your code gives the reason. If the reason is wrong, a claim that relies on it can be wrong. |
| **Not promised** | Outside the report, such as speed, or behavior that nobody wrote down. |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-report-dark.webp" />
    <img src=".github/assets/feature-report-light.webp" alt="An example report for src/cache.rs in three groups. Proved for every input: cache::insert keeps len() ≤ capacity, and cache::evict removes the oldest entry. Tested, or trusted with a reason: eviction order under concurrent inserts is tested; the hash function and the allocator are trusted, std, not modeled. Not promised: how fast it runs, and anything nobody wrote down. Caption: Proved means the proof checker ran and passed. Every other claim is marked tested or trusted, with its reason." width="600" />
  </picture>
</p>

## Install

The installer adds PDD Kit to each agent it finds. It installs for your user only, without `sudo`. It needs Node.js 24.20 or later. To check your version, run `node --version`.

On macOS and Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run in PowerShell:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

The installer prints each step, then one row for each agent, such as `installed`, `not found`, or `failed` and why. With `--agents claude` on Linux, the output ends like this:

```text
Agent        Result     Check
Claude Code  installed  claude plugin details pdd-kit@pdd-kit

What's left:
  Claude Code: Restart Claude Code.

ast_grep: PDD Kit's native module loads.

PDD Kit is installed in /home/you/.pdd-kit/app; the pdd-kit command is /home/you/.local/bin/pdd-kit.
To remove PDD Kit, run: pdd-kit uninstall
```

Do what the `What's left` lines say. Then run the command in each agent's `Check` column. For Claude Code, `claude plugin details pdd-kit@pdd-kit` lists the PDD Kit skills and the `pdd-kit` and `pldb` MCP servers. To check inside any agent, start it in a project and ask `Use ast_grep to list every function in FOLDER.` Replace `FOLDER` with the full path of a folder in the project. The answer lists each function with its file and line.

For the checks of each agent, see [Verify your install](docs/reference/verifying-your-install.md). For every step and option, see [Install PDD Kit](docs/getting-started/installation.md).

The installer takes the following options:

| macOS and Linux | Windows | What it does |
| --- | --- | --- |
| `--version TAG` | `-Version TAG` | Installs this release, such as `v0.2.0`, instead of the latest stable one. Name a prerelease here to install it. |
| `--prerelease` | `-Prerelease` | Installs the newest release, also if it is a prerelease. |
| `--minimal` | `-Minimal` | Installs PDD Kit and the `pdd-kit` command, and adds PDD Kit to no agent. |
| `--agents LIST` | `-Agents LIST` | Adds PDD Kit only to these agents, comma-separated, such as `claude,codex`. The names are `atomic`, `pi`, `claude`, `codex`, `copilot`, `droid`, `gemini`, `kiro`, `opencode` and `amp`. |
| `--dry-run` | `-DryRun` | Prints what the installer would change, and changes nothing. |

To pass options on macOS and Linux, put them after `bash -s --`:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex
```

On Windows, put them after the script block:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,codex
```

The installer installs the latest stable release. While PDD Kit has no stable release, it installs the newest prerelease and tells you. Each release has a build for macOS, Linux and Windows, on x64 and arm64. The build includes the [native module](docs/reference/glossary.md#native-module) that `ast_grep` uses, so you need no compiler.

On other machines, the installer stops and installs nothing. To build PDD Kit there from source, see [CONTRIBUTING.md](CONTRIBUTING.md). To learn what the installer changes, see [What the installer changes](docs/getting-started/installation.md#what-the-installer-changes).

<details>
<summary>Install with your GitHub sign-in</summary>

When a download needs your GitHub sign-in, run the installer through the signed-in [GitHub CLI](https://cli.github.com). On macOS and Linux, run:

```bash
gh api repos/githubnext/pdd-kit/contents/scripts/install.sh -H "Accept: application/vnd.github.raw" | bash
```

On Windows, run in PowerShell:

```powershell
& ([scriptblock]::Create((gh api repos/githubnext/pdd-kit/contents/scripts/install.ps1 -H "Accept: application/vnd.github.raw" | Out-String)))
```

Pass options as before, for example `| bash -s -- --minimal`.

</details>

<details>
<summary>What setup does for each agent</summary>

[Setup](docs/reference/glossary.md#setup) uses each agent's own commands. It never replaces a `pdd-kit` [integration](docs/reference/glossary.md#integration) from another source. In the table, `PDD_KIT_DIR` is `~/.pdd-kit/app`, or your checkout.

| Agent | What setup does | Check | Guide |
| --- | --- | --- | --- |
| **Atomic** | Runs `atomic install PDD_KIT_DIR/apps/atomic-extension`. | `atomic list` | [README](apps/atomic-extension/README.md) |
| **Pi** | Runs `pi install PDD_KIT_DIR/apps/pi-extension`. | `pi list` | [README](apps/pi-extension/README.md) |
| **Claude Code** | Adds the PDD Kit marketplace and installs the `pdd-kit` plugin for your user. | `claude plugin details pdd-kit@pdd-kit` | [README](apps/claude-code-plugin/README.md) |
| **Codex** | Adds the PDD Kit marketplace, installs the `pdd-kit` plugin, and adds the `pdd-kit` MCP server, which serves `ast_grep`. | `codex mcp list` | [README](apps/codex/README.md) |
| **Copilot CLI** | Adds the PDD Kit marketplace and installs the `pdd-kit` plugin. | `copilot plugin list` | [README](apps/copilot/README.md) |
| **Droid** | Adds the PDD Kit marketplace and installs the `pdd-kit` plugin for your user. | `droid plugin list` | [README](apps/droid-plugin/README.md) |
| **Gemini CLI** | Links the PDD Kit extension. | `gemini extensions list` | [README](apps/gemini/README.md) |
| **Kiro CLI** | On macOS and Linux, installs the PDD Kit power. | `ls ~/.kiro/powers/installed/pdd-kit` | [README](apps/kiro-cli/README.md) |
| **OpenCode** | Adds the PDD Kit plugin to the `plugin` list in `~/.config/opencode/opencode.json`. | That `plugin` list | [README](apps/opencode-plugin/README.md) |
| **Amp** | Links the PDD Kit plugin into `~/.config/amp/plugins/pdd-kit`, and adds the `pldb` MCP server unless Amp already has one. | `amp plugins list` | [README](apps/amp-plugin/README.md) |

</details>

To add PDD Kit to an agent that you install later, run `pdd-kit setup` again.

### Update

Run the installer again. Setup then updates each agent's integration. In a checkout, run `git pull`, and then run the installer from the checkout.

### Uninstall

To remove PDD Kit from each agent and from your machine, run:

```bash
pdd-kit uninstall
```

Uninstall lists what it removes and keeps, and asks you to type `yes`. It keeps your plans. For its options, see [Uninstall](docs/getting-started/installation.md#uninstall).

## Try it

Start your agent in your project's folder, for example `cd my-project`, then `claude`. Then ask for what you want proved, in your own words:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
Plan lib/parser.c::parse, and keep its error behavior.
Which proof backend would take src/queue.ts, and why?
```

The agent loads the `pdd-kit-manual` skill, which picks one of two paths and tells you which:

- **Several [units](docs/reference/glossary.md#unit), or intent that is not clear:** PDD Kit writes a plan. It proves the plan after you approve it.
- **One small, pure function:** PDD Kit does the work inline and replies in the chat. It calls a result proved only if a check that it ran passed.

### What you see

On the plan path, you see these steps in your agent:

1. **Questions.** The agent reads your code, tests and history. In the chat, it asks only what they do not settle, with choices.
1. **The spec.** It writes the spec and SPOTs in your project, most often on your own code and tests. Two reviewers check them.
1. **The plan.** It writes the plan in `.pdd-kit/plans/SLUG/` in your project. `SLUG` is the folder name that the agent chooses and reports. Then it asks you to review the plan. Read `plan.md`, and tell the agent what to change. When the plan is `ready to prove`, reply `Prove the plan.` to approve it.
1. **The proof.** The first time a proof backend is needed, PDD Kit installs its proof tool in `~/.pdd-kit/tools`, which needs network access. Then it proves the code, and the adversaries try to break the proof.
1. **CI.** `pdd-ship` edits your build and CI files to run the proof, with no separate question. It pushes nothing unless you ask. To skip this step, ask for a proof only.
1. **The report.** The agent's last reply starts with the outcome: pass; blocked, with the blocker; or fail, with what is still open. Then it lists what is proved, tested and trusted, with each command that it ran and the exit code. Only a pass is a proof.

The agent sets the first line of `decisions.md` in the plan folder, and your reply does not change it. `Status: ready to prove` means that the plan check passed and both reviewers approved the spec. With `Status: draft`, PDD Kit proves the plan only when you ask for that plan, and the report says that the plan was not approved.

### Commands

You can also run the `pdd-kit` command yourself:

| Command | What it does |
| --- | --- |
| `pdd-kit setup` | Adds PDD Kit to each agent on this machine, or updates it. It takes `--agents LIST` and `--dry-run`, as the installer does. |
| `pdd-kit uninstall` | Removes PDD Kit from each agent and from this machine. |
| `pdd-kit tool …` | Runs a proof backend's tools and checks plans. `pdd-kit tool backend src/parser.rs::parse` names the backend for that function, and why. |
| `pdd-kit mcp` | Serves `ast_grep` to an agent over the Model Context Protocol (MCP). |
| `pdd-kit help` | Prints the usage, or with `COMMAND`, the help of one command. |

## Fix common problems

The following table shows what to do when the installer or setup prints a problem:

| The output says | Do this |
| --- | --- |
| `PDD Kit can't load its native module for PLATFORM` | The `Load errors` line gives the error codes of the [native module](docs/reference/glossary.md#native-module) of the release, which does not load. Run the installer again. If the error stays, [open an issue](https://github.com/githubnext/pdd-kit/issues) with the error and the output of `pdd-kit setup --dry-run`. Remove any private path or secret from them first. For other errors, see [Structural source search](packages/core/docs/ast-grep.md). |
| `No release of PDD Kit is built for this machine`, or a release `has no build for this machine` | No release has a build for your machine. To build PDD Kit from source, see [CONTRIBUTING.md](CONTRIBUTING.md). That build needs Rust and a C compiler. |
| `… is not on PATH, and agents need pdd-kit there` | Run the command that the installer prints after this line, then open a new terminal. |
| `not found: no claude in an absolute PATH folder`, or another agent | Install the agent, or put its command on your `PATH`. Then run `pdd-kit setup`. |
| `failed:` and a reason, in an agent's row | Fix what the reason says, then run `pdd-kit setup` again. |

For other problems, see [Troubleshooting](docs/getting-started/installation.md#troubleshooting). To ask for help, see [Support](SUPPORT.md).

## How it works

The `pdd-kit-manual` skill picks the path for your request. The workflow skills then take the work from intent to a proof in your build:

```mermaid
flowchart LR
    ask["You describe<br/>the behavior"] --> route{"pdd-kit-manual"}
    route -- "one small,<br/>pure function" --> inline["Inline work"]
    route -- "several units or<br/>unclear intent" --> plan["pdd-plan<br/>spec, SPOTs,<br/>2 reviewers"]
    plan -- "findings" --> plan
    plan -- "you approve the plan" --> prove["pdd-prove<br/>proof, 2 adversaries"]
    prove -- "break found" --> prove
    prove --> ship["pdd-ship<br/>build and CI gate"]
    inline --> report["Report<br/>proved · tested · trusted"]
    ship --> report
```

Planning stops after five review rounds, and proving after ten rounds of attacks. Each reports what is still open.

<details>
<summary>Planning, step by step</summary>

`pdd-plan` settles intent before anyone proves code. Two reviewers must approve the spec in the same round:

```mermaid
flowchart LR
    intent["Settle intent<br/>read code, ask what's open"] --> spec["Choose backends,<br/>write and check<br/>the spec and SPOTs"]
    spec --> revA["Reviewer A"]
    spec --> revB["Reviewer B"]
    revA --> gate{"Both approve<br/>in one round?"}
    revB --> gate
    gate -- "findings" --> spec
    gate -- "yes" --> write["Write the plan<br/>.pdd-kit/plans/"]
```

The check runs the backend's checker on the spec, and then mutation-tests it. A change to the spec that nothing catches shows a clause that nothing pins. For the details, see [Spec quality](packages/core/docs/spec-quality.md).

</details>

<details>
<summary>Proving, step by step</summary>

`pdd-prove` proves the code against the approved spec. Then two adversaries try to break it:

```mermaid
flowchart LR
    prove["Implement and prove<br/>against the spec"] --> adv
    subgraph adv["Two adversaries"]
        advA["Adversary A"]
        advB["Adversary B"]
    end
    adv --> gate{"Neither breaks it<br/>in the same round?"}
    gate -- "break found" --> repair["Fix the code or the proof,<br/>never weaken the spec"]
    repair --> adv
    gate -- "yes" --> wire["Wire the proof into<br/>build and CI"]
```

</details>

<details>
<summary>Which proof backend checks your code</summary>

PDD Kit does not guess. The language's backend runs its pinned tool on your code to decide whether it can prove the code in place.

```mermaid
flowchart TB
    unit["A unit of your code"] --> named{"Does the plan, or a project<br/>setting for its path, name a backend?"}
    named -- "yes" --> explicit["Use that backend,<br/>or stop and say why"]
    named -- "no" --> protocol{"A protocol between<br/>several actors?"}
    protocol -- "yes" --> tla["A TLA+ model"]
    protocol -- "no" --> inplace{"Does the language's backend<br/>accept the code in place?"}
    inplace -- "yes" --> proved["Prove it in place<br/>Verus, LemmaScript, Pulse"]
    inplace -- "no" --> machine{"A state machine?"}
    machine -- "yes" --> tla
    machine -- "no" --> trusted["A trusted boundary<br/>with tests"]
```

No backend names a fallback. Code that its backend refuses, or that no backend takes, stays a trusted boundary with tests, unless it is a state machine. To see the choice and the reason, run `pdd-kit tool backend FILE`. For the full order, see [Proof backends and tool pins](packages/core/docs/proof-backends.md).

</details>

<details>
<summary>How PDD Kit plugs into your agent</summary>

PDD Kit is one core with a thin integration for each agent:

```mermaid
flowchart TB
    subgraph agents["Your coding agent"]
        native["Extension or plugin<br/>Atomic, Pi, OpenCode, Amp"]
        plugin["Plugin, extension or power<br/>Claude Code, Codex, Copilot CLI,<br/>Droid, Gemini CLI, Kiro CLI"]
    end
    subgraph core["PDD Kit core"]
        skills["Skills"]
        cmd["pdd-kit command"]
        grep["ast_grep"]
        backends["Proof backends<br/>at pinned versions"]
    end
    native --> skills
    native -- "built-in tool" --> grep
    plugin --> skills
    plugin -- "pdd-kit mcp" --> cmd
    skills -- "pdd-kit tool" --> cmd
    cmd --> grep
    cmd --> backends
```

Every agent gets the same parts:

| Part | What it is |
| --- | --- |
| Skills | The workflow, in the [Agent Skills](https://agentskills.io) format, with one skill for each proof backend. |
| `pdd-kit` command | Installs and checks the proof tools. |
| `ast_grep` | Structural code search in 62 grammars, the proof languages among them. |
| `pldb` | An [MCP server](docs/reference/glossary.md#mcp-server) that searches programming-language research papers. |

Each integration brings these parts with it. Where an agent's plugin cannot hold a part, setup adds it: the `pdd-kit` MCP server for Codex, and `pldb` for Amp.

</details>

The [repository map](docs/agent-guides/project-and-development.md) shows where each part lives.

## Get help

To report a bug, ask a question or suggest a feature, see [SUPPORT.md](SUPPORT.md).

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Do not report it in an issue or a pull request.

## Contributing

To make a development checkout, run the checks and open a pull request, see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone who takes part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

PDD Kit is released under the MIT License: see [LICENSE.md](LICENSE.md). Third-party code and skills keep their own licenses, which [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists.
