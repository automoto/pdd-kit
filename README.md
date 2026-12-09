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
  <a href="#install">Install</a> · <a href="#try-it">Try it</a> · <a href="#how-it-works">How it works</a> · <a href="docs/getting-started/installation.md">Installation guide</a> · <a href="docs/reference/verifying-your-install.md">Verify your install</a>
</p>

# PDD Kit

Proof-Driven Development Kit (PDD Kit) adds formal verification to the coding agent you already use. It plans a spec with you, proves your code against it, and reports what is proved, tested and trusted.

**It plugs into your agent.** One installer adds PDD Kit to each agent it finds. Every agent gets the same skills, the `pdd-kit` command and the `ast_grep` code-search tool. You work in your agent, with no separate app.

## What it does

### Plan a spec with you

Ask in plain words: "Prove that `src/cache.rs::insert` keeps the capacity bound." PDD Kit reads the code, tests and history. It asks you only what they do not settle. Then it writes the spec on your code, or in a model, with SPOTs: small concrete behaviors that the spec must imply. Two independent reviewers check the spec before you approve the plan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-plan-dark.webp" />
    <img src=".github/assets/feature-plan-light.webp" alt="A conversation. lavaman131 asks: Prove that src/cache.rs::insert keeps the capacity bound. pdd-plan replies: The code and tests don't say which entry goes when the cache is full, and offers two choices, The oldest, which is selected, and The least recently used. Below: spec, contracts and SPOTs, 2 reviewers passed, and an Approve button. Caption: You approve the spec first. PDD Kit reads the code, tests and history, and asks only what they don't settle." width="600" />
  </picture>
</p>

### Prove the code

PDD Kit proves the code in place when the language's proof tool accepts it. Verus proves Rust, LemmaScript proves TypeScript, and Pulse proves C and C#. TLA+ checks a model of each protocol and state machine, and tests tie the model to your code. Other code stays a trusted boundary with tests.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-prove-dark.webp" />
    <img src=".github/assets/feature-prove-light.webp" alt="Two grids of 72 squares, one square per input. Tests, 6 of 72 inputs: six squares are green, the rest were never checked, and the bug at len = capacity slips past. Proof, all 72: 71 squares are green and the same bug is caught in red. Caption: Tests check some inputs. A proof checks the property for every input the spec covers, so the case nobody thought of is caught too." width="600" />
  </picture>
</p>

### Act on what fails

Once the proof passes, two adversaries, separate agents on other model families, try to break it. They report a failing test or counterexample, and your agent fixes the code or the proof, never the spec. The proof stands when both fail to break it in the same round.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-fail-dark.webp" />
    <img src=".github/assets/feature-fail-light.webp" alt="A timeline of four steps. Proof passed, round 1: the proof checker ran and passed. An adversary from another model family: Counterexample: the proof trusts that the clock never goes back. When it does, evict removes the newest entry, marked found one. Your agent: Fixed the code: entries are ordered by an insertion counter, not the clock. The spec stays put, marked prove again. Round 2, both adversaries: Neither could break it, so the proof stands, marked stands. Caption: Whatever breaks goes back to your agent. It fixes the code or the proof, never the spec. The proof stands when both adversaries fail in the same round." width="600" />
  </picture>
</p>

### Ship it, and report honestly

`pdd-ship` adds the proof to your build and CI, so a change that breaks the proof fails CI. Each claim is marked as proved, tested or trusted, and every assumption is listed with its reason. A result is called proved only when the proof checker ran and passed.

PDD Kit installs each proof tool at a pinned version the first time a request needs it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-report-dark.webp" />
    <img src=".github/assets/feature-report-light.webp" alt="An example report for src/cache.rs in three groups. Proved for every input: cache::insert keeps len() ≤ capacity, and cache::evict removes the oldest entry. Tested, or trusted with a reason: eviction order under concurrent inserts is tested; the hash function and the allocator are trusted, std, not modeled. Not promised: how fast it runs, and anything nobody wrote down. Caption: Proved means the proof checker ran and passed. Every other claim is marked tested or trusted, with its reason." width="600" />
  </picture>
</p>

## Install

The installer adds PDD Kit to each agent it finds. It needs Node.js 24.20 or later.

On macOS and Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run in PowerShell:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

Then start a new session in each agent. To check the install, see [Verify your install](docs/reference/verifying-your-install.md). For every step and option, see [Install PDD Kit](docs/getting-started/installation.md).

The installer takes the following options:

| macOS and Linux | Windows | What it does |
| --- | --- | --- |
| `--version TAG` | `-Version TAG` | Installs this release, such as `v0.2.0`, instead of the latest stable one. Name a prerelease here to install it. |
| `--minimal` | `-Minimal` | Installs PDD Kit and the `pdd-kit` command, and adds PDD Kit to no agent. |
| `--agents LIST` | `-Agents LIST` | Adds PDD Kit only to these agents, comma-separated, such as `claude,codex`. |
| `--dry-run` | `-DryRun` | Prints what the installer would change, and changes nothing. |

To pass options on macOS and Linux, put them after `bash -s --`:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash -s -- --agents claude,codex
```

On Windows, put them after the script block:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Agents claude,codex
```

When no stable release has a build for your machine, the installer builds PDD Kit from source with `git`. Without Rust and a C compiler, PDD Kit still installs, but `ast_grep` is not available. A release that you name with `--version` installs only from its build, so without one the installer stops. To learn what the installer changes on your machine, see [What the installer changes](docs/getting-started/installation.md#what-the-installer-changes).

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

### What setup does for each agent

Setup uses each agent's own commands. It never replaces a `pdd-kit` integration from another source. In the table, `PDD_KIT_DIR` is `~/.pdd-kit/app`, or your checkout.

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

To add PDD Kit to an agent that you install later, run `pdd-kit setup` again.

### Update

Run the installer again. Setup then updates each agent's integration. In a checkout, run `git pull`, and then run the installer from the checkout.

### Uninstall

To remove PDD Kit from each agent and from your machine, run:

```bash
pdd-kit uninstall
```

Uninstall lists what it removes and keeps, and asks you to type `yes`. It keeps integrations from other sources, checkouts and your plans. It also keeps files in `~/.pdd-kit/app` that the installer did not put there, or that changed. Use these options:

- `--dry-run` prints the list and removes nothing.
- `--yes` removes without asking, also with `--purge`.
- `--purge` also removes each proof-tool folder that PDD Kit installed and marked. It removes the whole folder, with any file in it. You type `purge` to confirm.

For the full list of what uninstall removes and keeps, see [Install PDD Kit](docs/getting-started/installation.md).

## Try it

Start your agent in a project. Then ask for what you want proved, in your own words:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
Plan parser.py::parse, and keep its error behavior.
Which proof backend would take src/queue.ts, and why?
```

The agent loads the `pdd-kit-manual` skill, which picks the path:

- **Several units, or intent that is not clear:** PDD Kit writes a plan. It proves the plan after you approve it.
- **One small, pure function:** PDD Kit does the work inline.

PDD Kit proves a plan that you did not approve only when you ask. The report then says so.

### Commands

You can also run the `pdd-kit` command yourself:

| Command | What it does |
| --- | --- |
| `pdd-kit setup` | Adds PDD Kit to each agent on this machine, or updates it. |
| `pdd-kit uninstall` | Removes PDD Kit from each agent and from this machine. |
| `pdd-kit tool …` | Runs a proof backend's tools and checks plans. `pdd-kit tool backend src/parser.rs::parse` names the backend for that function, and why. |
| `pdd-kit mcp` | Serves `ast_grep` to an agent over the Model Context Protocol (MCP). |
| `pdd-kit help` | Prints the usage, or with `COMMAND`, the help of one command. |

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

### How PDD Kit plugs into your agent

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
| `pldb` | An MCP server that searches programming-language research papers. |

The [repository map](docs/agent-guides/project-and-development.md) shows where each part lives.

## Get help

To report a bug, ask a question or suggest a feature, see [SUPPORT.md](SUPPORT.md).

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Do not report it in an issue or a pull request.

## Contributing

To make a development checkout, run the checks and open a pull request, see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone who takes part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

PDD Kit is released under the MIT License: see [LICENSE.md](LICENSE.md). Third-party code and skills keep their own licenses, which [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists.
