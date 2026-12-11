<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/hero-light.png" />
    <img src=".github/assets/hero-light.png" alt="PDD Kit: Proof infrastructure to make agent code trustable." width="100%" />
  </picture>
</p>

<p align="center">
  <em>PDD Kit is built with PDD Kit.</em>
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#how-it-works">How it works</a> · <a href="#supported-languages">Supported languages</a> · <a href="#supported-agents">Supported agents</a>
</p>

Proof-Driven Development Kit (PDD Kit) adds formal verification to the coding agent of your choice. It plans a [spec](docs/reference/glossary.md#spec) with you, proves your code against it, and ships that verified code while reporting what is [proven, tested, and trusted](#ship-it-and-report-honestly).

## What is formal verification?

Formal verification is a methodology that lets you mathematically prove that every case you defined is correct.

### Why should I care?

Your coding agent writes code faster than anyone can review it, and tests check only the examples someone thought to write. A proof checks every case you defined, so you can trust what your agent ships without reading every line.

PDD Kit lets you write correct code with the agent you already use. If this sounds like something you'd like, **[Try it now&nbsp;→](#install)**.

## What it does

### Plan a spec with you

Ask PDD Kit to "Verify my codebase." PDD Kit reads your code, tests and history, proposes what to prove, and asks you when it needs more context. Then it writes the [spec](docs/reference/glossary.md#spec) on your code, or in a [model](docs/reference/glossary.md#model), with [SPOTs](docs/reference/glossary.md#spot): small concrete examples the spec must imply. Two independent [reviewers](docs/reference/glossary.md#reviewers-and-adversaries) check the spec for inconsistencies before you approve the plan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-plan-dark.webp" />
    <img src=".github/assets/feature-plan-light.webp" alt="A conversation. lavaman131 asks: Verify my codebase. pdd-plan replies: Found in src/cache.rs, insert should never grow the cache past its capacity. The code and tests don't say which entry goes when the cache is full, and offers two choices, The oldest, which is selected, and The least recently used. Below: plan, spec and tests, 2 reviewers passed, and an Approve button. Caption: You approve the spec first. PDD Kit reads your code, tests and history, and asks you when it needs more context." width="600" />
  </picture>
</p>

### Prove the code

PDD Kit proves code in [supported languages](#supported-languages) directly [in place](docs/reference/glossary.md#in-place) when the language's [proof tool](docs/reference/glossary.md#proof-tool) accepts it. For protocols and state machines, it checks a [model](docs/reference/glossary.md#model) and ties it to your code with tests. Everything else stays a [trusted](#ship-it-and-report-honestly) boundary: tests check it, and the report says no proof covers it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-prove-dark.webp" />
    <img src=".github/assets/feature-prove-light.webp" alt="Two grids of 72 squares, one square per input. Tests, 6 of 72 inputs: six squares are green, the rest were never checked, and the bug at len = capacity slips past. Proof, all 72: 71 squares are green and the same bug is caught in red. Caption: Tests check some inputs. A proof checks the property for every input the spec covers, so the case nobody thought of is caught too." width="600" />
  </picture>
</p>

### Security testing

A passing proof shows that the code does what its spec says. It can't show that the spec says what you meant. So once the proof passes, two [adversaries](docs/reference/glossary.md#reviewers-and-adversaries), separate agents on other model families, run attacker-style tests to find what a proof can't:

- **A spec that doesn't match what you meant.** It might be vacuous: every output meets it, so the proof promises nothing. Its requirements might contradict each other. Or it might leave out a case you care about, such as an injection.
- **A trusted call that doesn't behave as its spec says.** The proof [trusts](docs/reference/glossary.md#trusted) calls it can't see into, such as the system clock or a library, to behave as their specs state. The adversaries look for where they don't.
- **Something the spec doesn't cover.** For example, how fast the code runs or how much memory it uses, what a person sees in the UI, or something that should eventually happen but never does.

These are tests, not proofs, so they can miss things. Each adversary reports what it finds as a failing test or counterexample. Your agent fixes the code or the proof. When the spec itself is wrong, your agent brings a revised spec back to you to approve, and never weakens it on its own. The proof stands when both adversaries fail to break it in the same round. Your agent starts them as sub-agents or in separate sessions, or asks you to start one. Without them, the report says that nobody attacked the proof.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-fail-dark.webp" />
    <img src=".github/assets/feature-fail-light.webp" alt="A timeline of six steps. Proof passed, round 1: the proof checker ran and passed. Adversary A, from another model family: Vacuous spec: every output meets evict's ensures, so the proof promises nothing, marked spec broken. lavaman131, you: Approved the stronger spec your agent brought back: evict removes the oldest entry, marked approved. Adversary B, round 2: Counterexample: the proof trusts the clock never goes back. When it does, evict removes the newest entry, marked trust broken. Your agent: Fixed the code: entries are ordered by an insertion counter, not the clock, marked prove again. Round 3, both adversaries: Neither could break it, so the proof stands, marked stands. Caption: Security testing looks for what a proof can't show. Your agent fixes the code or the proof. A spec fix comes back to you to approve." width="600" />
  </picture>
</p>

### Ship it, and report honestly

`pdd-ship` wires the proof into your build and GitHub Actions CI, so a change that breaks a proof fails CI before it merges.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-ci-dark.webp" />
    <img src=".github/assets/feature-ci-light.webp" alt="A passing GitHub Actions workflow run for githubnext/pdd-kit test.yml on main at commit c3a2835. Four passing checks are listed with green checkmarks: proofs (Verus) for packages/natives/kernel with trust account: justified in 12m 40s, proofs (LemmaScript) across 24 runners with trust account: justified in 13m 56s, proofs (TLA+) for models/tla with no error has been found in 9m 10s, and test (ubuntu-latest) across 8 runners in 5m 53s. Footer reads GitHub Actions, Verus, LemmaScript and TLA+, All checks passed. Caption: Proofs run in Continuous Integration (CI). A change that breaks a proof or drops a TRUSTED reason fails CI before it merges." width="600" />
  </picture>
</p>

PDD Kit never claims more than it has proven. For any code it ships, it returns one of four labels:

| Label | What it means for you |
| --- | --- |
| **Proven** | The proof checker ran and passed. The claim holds for every input the spec covers. |
| **Tested** | Tests ran and passed for the inputs they check. Other inputs are not checked. |
| **Trusted** | Assumed without a proof, such as a library or the operating system, with a `// TRUSTED:` reason in your code. |
| **Not applicable** | Outside what a proof checks, such as runtime speed or behavior nobody specified. |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-report-dark.webp" />
    <img src=".github/assets/feature-report-light.webp" alt="An example report for src/cache.rs in three groups. Proven for every input: cache::insert keeps len() ≤ capacity, and cache::evict removes the oldest entry. Tested, or trusted with a reason: eviction order under concurrent inserts is tested; the hash function and the allocator are trusted, std, not modeled. Not applicable: how fast it runs, and anything nobody specified. Caption: Proven means the proof checker ran and passed. Every other claim is marked tested, trusted with its reason, or not applicable." width="600" />
  </picture>
</p>

## Project status

PDD Kit is a research prototype from [GitHub Next](https://githubnext.com), under active development. Commands, options and files can change from one release to the next. Each release's notes on the [Releases page](https://github.com/githubnext/pdd-kit/releases) list its changes.

**What it is for.** PDD Kit adds formal verification to the coding agent you already use. It plans a spec with you, proves your code against it, and adds the proof checks to your build and CI. It isn't a proof tool of its own: it runs existing ones, such as Verus and LemmaScript. Your tests stay, as evidence rather than proof.

**What it doesn't do.** Know these limits before you rely on a result:

- A proof covers only what its spec says. A passing proof can't show that the spec says what you meant.
- Code that no proof tool checks, and calls that a proof can't see into, stay [trusted](docs/reference/glossary.md#trusted). Tests check them, and the report names each one with its reason.
- [Security testing](#security-testing) is testing, not proof, so it can miss things.
- PDD Kit proves Rust, TypeScript, C and C# in place. Other languages get a TLA+ model for protocols and state machines, or stay trusted. See [Supported languages](#supported-languages).
- It works only in the [supported agents](#supported-agents).

**What's next.** Planned work and known problems are tracked in [GitHub issues](https://github.com/githubnext/pdd-kit/issues). Contributions are welcome: see [Contributing](#contributing).

## Getting started

Install PDD Kit once, then ask your coding agent to verify your code.

### Requirements

- macOS, Linux or Windows, on an x64 or arm64 processor.
- [Node.js](https://nodejs.org) 24.20 or later, with `npm` on your `PATH`. To check, run `node --version` and `npm --version`.
- At least one [supported agent](#supported-agents).
- Network access the first time you use each [proof backend](docs/reference/glossary.md#proof-backend). PDD Kit then downloads the proof tools that it pins and checks them. It installs most of them in `~/.pdd-kit/tools`, or in the folder that `PDD_KIT_TOOLS_HOME` names.
- To prove Rust code on Linux: glibc 2.38 or later, such as Ubuntu 24.04 or Debian 13. Verus, the Rust proof tool, needs it.
- To check TLA+ models: a Java runtime on your `PATH`, Java 8 or later for TLC and Java 21 or later for Apalache. PDD Kit doesn't install Java.

For the full list, see [Install PDD Kit](docs/getting-started/installation.md#before-you-begin).

### Install

The installer installs for your user only, without `sudo`, and adds PDD Kit to every [supported agent](#supported-agents) it finds.

On macOS and Linux, run:

```bash
curl -fsSL https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.sh | bash
```

On Windows, run in PowerShell:

```powershell
irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
```

Restart your agent if the installer asks. Prebuilt releases include the [native module](docs/reference/glossary.md#native-module) for macOS, Linux and Windows on x64 and arm64, so you need no compiler.

<details>
<summary>Installer options, GitHub sign-in, update and uninstall</summary>

The installer takes these options:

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

When a download needs your GitHub sign-in, run the installer through the signed-in [GitHub CLI](https://cli.github.com). On macOS and Linux, run:

```bash
gh api repos/githubnext/pdd-kit/contents/scripts/install.sh -H "Accept: application/vnd.github.raw" | bash
```

On Windows, run in PowerShell:

```powershell
& ([scriptblock]::Create((gh api repos/githubnext/pdd-kit/contents/scripts/install.ps1 -H "Accept: application/vnd.github.raw" | Out-String)))
```

- **Update:** run the installer again. In a checkout, run `git pull`, then run the installer from the checkout.
- **Uninstall:** run `pdd-kit uninstall`. It lists what it removes and keeps, asks you to type `yes`, and keeps your plans.
- **Full guide:** see [Install PDD Kit](docs/getting-started/installation.md), [Verify your install](docs/reference/verifying-your-install.md) and [Troubleshooting](docs/getting-started/troubleshooting.md).

</details>

### Run your first proof

Start your coding agent in your project folder, then ask:

```text
Verify my codebase.
```

Your agent loads PDD Kit, reads your code and tests, and asks you when it needs more context. For one small pure function it works inline. For larger code it writes a [plan](docs/reference/glossary.md#plan) in `.pdd-kit/plans/` for you to approve, installs the needed proof tool on first use, and proves the code.

For walkthroughs, more example prompts and CLI commands, see [Demos](docs/getting-started/demos.md).

## Supported languages

PDD Kit proves these languages [in place](docs/reference/glossary.md#in-place), directly in the code you already have:

| Language | Proof tool |
| --- | --- |
| **Rust** | Verus |
| **TypeScript** | LemmaScript |
| **C** | Pulse |
| **C#** | Pulse |

Other languages, such as Python or Go, are covered by a TLA+ [model](docs/reference/glossary.md#model) checked against your code for protocols and state machines, or stay a [trusted](docs/reference/glossary.md#trusted) boundary that tests check. For how PDD Kit selects a backend and pins each tool, see [Proof backends](packages/core/docs/proof-backends.md).

## Supported agents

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

In the table, `PDD_KIT_DIR` is `~/.pdd-kit/app`, or your checkout. [Setup](docs/reference/glossary.md#setup) uses each agent's own commands and never replaces a `pdd-kit` [integration](docs/reference/glossary.md#integration) from another source. For full per-agent checks, see [Verify your install](docs/reference/verifying-your-install.md).

## How it works

The `pdd-kit-manual` skill picks the path for your request. The workflow skills then take the work from intent to a proof in your build:

```mermaid
flowchart LR
    ask["You describe<br/>the behavior"] --> route{"pdd-kit-manual"}
    route -- "one small,<br/>pure function" --> inline["Inline work"]
    route -- "several units or<br/>unclear intent" --> plan["pdd-plan<br/>spec, SPOTs,<br/>2 reviewers"]
    plan -- "findings" --> plan
    plan -- "you approve the plan" --> prove["pdd-prove<br/>proof, 2 adversaries"]
    prove -- "code or proof<br/>broken" --> prove
    prove -- "spec broken" --> plan
    prove --> ship["pdd-ship<br/>build and CI gate"]
    inline --> report["Report<br/>proven · tested<br/>trusted · not applicable"]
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

`pdd-prove` proves the code against the approved spec. Then two adversaries test for what the proof can't show:

```mermaid
flowchart LR
    prove["Implement and prove<br/>against the spec"] --> adv
    subgraph adv["Two adversaries"]
        advA["Adversary A"]
        advB["Adversary B"]
    end
    adv --> gate{"Neither breaks it<br/>in the same round?"}
    gate -- "code or proof broken" --> repair["Fix the code<br/>or the proof"]
    repair --> adv
    gate -- "spec broken" --> respec["Revise the spec for you<br/>to approve, never weaken it"]
    respec --> prove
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

More docs: [Demos](docs/getting-started/demos.md) · [Install guide](docs/getting-started/installation.md) · [Troubleshooting](docs/getting-started/troubleshooting.md) · [Glossary](docs/reference/glossary.md) · [Repository map](docs/agent-guides/project-and-development.md).

## Contributing

To make a development checkout, run the checks and open a pull request, see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone who takes part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

PDD Kit is released under the MIT License: see [LICENSE.md](LICENSE.md). Third-party code and skills keep their own licenses, which [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists.

## Maintainers

PDD Kit is maintained by [GitHub Next](https://githubnext.com). Its maintainer is [@lavaman131](https://github.com/lavaman131), as [CODEOWNERS](.github/CODEOWNERS) lists.

## Support

For common installer and setup errors, see [Troubleshooting](docs/getting-started/troubleshooting.md). To report a bug, ask a question or suggest a feature, see [SUPPORT.md](SUPPORT.md).

The maintainers try to answer issues, but there is no fixed response time. GitHub Support and GitHub Enterprise Support plans don't cover this project.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Do not report it in an issue or a pull request.

## Acknowledgements

PDD Kit builds on the work of these projects:

- **Proof tools:** [Verus](https://github.com/verus-lang/verus), [LemmaScript](https://github.com/midspiral/lemmascript), [Lean 4](https://github.com/leanprover/lean4), [F\* and Pulse](https://github.com/FStarLang/FStar), [PAL](https://github.com/FStarLang/pal), [pal-csharp](https://github.com/FStarLang/pal-csharp), [KaRaMeL](https://github.com/FStarLang/karamel), the [Z3](https://github.com/Z3Prover/z3) solver, the [TLA+ tools](https://github.com/tlaplus/tlaplus) and [Apalache](https://github.com/apalache-mc/apalache).
- **The native module:** [ast-grep](https://github.com/ast-grep/ast-grep), [tree-sitter](https://github.com/tree-sitter/tree-sitter) and the grammars PDD Kit vendors, [napi-rs](https://github.com/napi-rs/napi-rs) and [cap-std](https://github.com/bytecodealliance/cap-std).
- **Skills that PDD Kit adapted:** [proof-copilot](https://github.com/FStarLang/proof-copilot) from the F\* project, [leanprover/skills](https://github.com/leanprover/skills) and [lean4-skills](https://github.com/cameronfreer/lean4-skills).

For each project's license and the version or commit that PDD Kit uses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
