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

Proof-Driven Development Kit (PDD Kit) adds formal verification to your coding agent of choice. It helps you create a formal spec, proves your code against it, and helps you ship that verified code while reporting what is proven, tested, and trusted without manual code review.

## What is formal verification?

[Formal verification](https://en.wikipedia.org/wiki/Formal_verification) is a methodology that lets you mathematically prove the correctness of your code.

### Why should I care?

Your coding agent writes code faster than anyone can review manually, and tests check only the examples someone thought to write. A proof checks every case you defined, so you can trust what your agent ships without reading every line.

PDD Kit lets you write correct and secure code with the agent you already use. If this sounds like something you'd like, **[Install it here&nbsp;→](#install)**.

## What it does

### Plan a spec with you

Start by asking PDD Kit to "Verify my codebase." PDD Kit reads your code, tests and history, proposes what to prove, and asks you when it needs more context. Then it annotates your code with a formal spec, a more precise version of a natural language spec, or a formal model that mirrors your code. Formal specs are validated using small proof-oriented tests (SPOTs) which check the spec for inconsistencies.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-plan-dark.webp" />
    <img src=".github/assets/feature-plan-light.webp" alt="A conversation. lavaman131 asks: Verify my codebase. pdd-plan replies: Found in src/cache.rs, insert should never grow the cache past its capacity. The code and tests don't say which entry goes when the cache is full, and offers two choices, The oldest, which is selected, and The least recently used. Below: plan, spec and tests, 2 reviewers passed, and an Approve button. Caption: You approve the spec first. PDD Kit reads your code, tests and history, and asks you when it needs more context." width="600" />
  </picture>
</p>

### Prove the code

PDD Kit proves the bodies of your code in the following [supported languages](#supported-languages) using the language's verifier tool. For protocols and state machines, it checks a formal model and ties it to your code with tests. Any component that cannot be formally verified stays as a trusted boundary: tests empirically verify it, and the generated PR outlines what components were trusted vs approved.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-prove-dark.webp" />
    <img src=".github/assets/feature-prove-light.webp" alt="Two grids of 72 squares, one square per input. Tests, 6 of 72 inputs: six squares are green, the rest were never checked, and the bug at len = capacity slips past. Proof, all 72: 71 squares are green and the same bug is caught in red. Caption: Tests check some inputs. A proof checks the property for every input the spec covers, so the case nobody thought of is caught too." width="600" />
  </picture>
</p>

### Security testing

A proof is a certificate that the code does what its spec says. It can't show that the spec captures your intent. So, once the proof passes, adversarial agents attack your system to find gaps in your formal spec.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-fail-dark.webp" />
    <img src=".github/assets/feature-fail-light.webp" alt="A timeline of six steps. Proof passed, round 1: the proof checker ran and passed. Adversary A, from another model family: Vacuous spec: every output meets evict's ensures, so the proof promises nothing, marked spec broken. lavaman131, you: Approved the stronger spec your agent brought back: evict removes the oldest entry, marked approved. Adversary B, round 2: Counterexample: the proof trusts the clock never goes back. When it does, evict removes the newest entry, marked trust broken. Your agent: Fixed the code: entries are ordered by an insertion counter, not the clock, marked prove again. Round 3, both adversaries: Neither could break it, so the proof stands, marked stands. Caption: Security testing looks for what a proof can't show. Your agent fixes the code or the proof. A spec fix comes back to you to approve." width="600" />
  </picture>
</p>

### Ship it

PDD Kit wires formal methods into your existing build and GitHub Actions CI, so a change that breaks a proof fails CI before your change merges.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-ci-dark.webp" />
    <img src=".github/assets/feature-ci-light.webp" alt="A passing GitHub Actions workflow run for githubnext/pdd-kit test.yml on main at commit c3a2835. Four passing checks are listed with green checkmarks: proofs (Verus) for packages/natives/kernel with trust account: justified in 12m 40s, proofs (LemmaScript) across 24 runners with trust account: justified in 13m 56s, proofs (TLA+) for models/tla with no error has been found in 9m 10s, and test (ubuntu-latest) across 8 runners in 5m 53s. Footer reads GitHub Actions, Verus, LemmaScript and TLA+, All checks passed. Caption: Proofs run in Continuous Integration (CI). A change that breaks a proof or drops a TRUSTED reason fails CI before it merges." width="600" />
  </picture>
</p>

PDD Kit never overstates what is proven. For any code it ships, it returns one of four labels to understand the guarantees in your code:

| Label | What it means for you |
| --- | --- |
| **Proven** | The proof checker ran and passed. The claim holds for every input the spec covers. |
| **Tested** | Tests ran and passed for the inputs they check. Other inputs are not checked. |
| **Trusted** | Assumed without a proof, such as an unverified external library. |
| **Not applicable** | Outside what a proof checks, such as runtime speed or behavior nobody specified. |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-report-dark.webp" />
    <img src=".github/assets/feature-report-light.webp" alt="An example report for src/cache.rs in three groups. Proven for every input: cache::insert keeps len() ≤ capacity, and cache::evict removes the oldest entry. Tested, or trusted with a reason: eviction order under concurrent inserts is tested; the hash function and the allocator are trusted, std, not modeled. Not applicable: how fast it runs, and anything nobody specified. Caption: Proven means the proof checker ran and passed. Every other claim is marked tested, trusted with its reason, or not applicable." width="600" />
  </picture>
</p>

## Project status

PDD Kit is a research prototype from [Microsoft Research](https://www.microsoft.com/en-us/research/) and [GitHub Next](https://githubnext.com), under active development. The project is subject to significant change between releases. Each release's notes on the [Releases page](https://github.com/githubnext/pdd-kit/releases) list its changes.

**What it is for.** PDD Kit adds formal verification to the coding agent you already use. It plans a spec with you, proves your code against it, and adds the proof checks to your build and CI. It isn't a proof tool of its own: it runs existing ones. Empirical testing is used to cover code that cannot be formally verified.

**What it doesn't do.** Know these limits before you rely on a result:

- A proof covers only what its formal spec says. A passing proof can't show that the spec matches your original intent.
- Code that no verifier tool checks, and calls that a proof can't see into, stay trusted. Tests check them, and a report names each one with its reason.
- PDD Kit currently only supports a limited number of languages. See [Supported languages](#supported-languages) for more info.

**What's next.** Planned work and known problems are tracked in [GitHub issues](https://github.com/githubnext/pdd-kit/issues). Contributions are welcome: see [Contributing](#contributing).

## Getting started

Install PDD Kit once, then ask your coding agent to verify your code.

### Requirements

- macOS, Linux or Windows, on an x64 or arm64 processor.
- [Node.js](https://nodejs.org) 24.20 or later.
- At least one [supported coding agent](#supported-agents).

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

Restart your agent if the installer asks. Prebuilt releases include the native module for macOS, Linux and Windows on x64 and arm64, so you need no compiler.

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

Your agent loads PDD Kit, reads your code and tests, and asks you when it needs more context. For one small pure function it works inline. For larger code it writes a plan artifact in `.pdd-kit/plans/` for you to approve, installs the needed proof tool on first use, and proves the code.

For walkthroughs, more example prompts and CLI commands, see [Demos](docs/getting-started/demos.md).

## Supported languages

PDD Kit proves these languages in-place, directly in the code you already have:

| Language | Proof tool |
| --- | --- |
| **Rust** | Verus |
| **TypeScript** | LemmaScript |
| **C** | Pulse |
| **C#** | Pulse |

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

In the table, `PDD_KIT_DIR` is `~/.pdd-kit/app`, or your checkout.

## How it works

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

<details>
<summary>Planning, step by step</summary>

`pdd-plan` settles intent before anyone proves code. Developers should play an active role in this process:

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

</details>

<details>
<summary>Proving, step by step</summary>

`pdd-prove` proves the code against the approved spec. This happens autonomously without human oversight.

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

PDD Kit's language backend runs its pinned tool on your code to decide whether it can prove the code.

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

</details>

More docs: [Demos](docs/getting-started/demos.md) · [Install guide](docs/getting-started/installation.md) · [Troubleshooting](docs/getting-started/troubleshooting.md) · [Repository map](docs/agent-guides/project-and-development.md).

## Contributing

To make a development checkout, run the checks and open a pull request, see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone who takes part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

PDD Kit is released under the MIT License: see [LICENSE.md](LICENSE.md). Third-party code and skills keep their own licenses, which [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists.

## Maintainers

PDD Kit is maintained by [Microsoft Research](https://www.microsoft.com/en-us/research/) and [GitHub Next](https://githubnext.com). Its maintainer are in the [CODEOWNERS](.github/CODEOWNERS) list.

## Support

For common installer and setup errors, see [Troubleshooting](docs/getting-started/troubleshooting.md). To report a bug, ask a question or suggest a feature, see [SUPPORT.md](SUPPORT.md).

The maintainers try to answer issues, but there is no fixed response time. GitHub Support and GitHub Enterprise Support plans don't cover this project.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Do not report it in an issue or a pull request.

## Acknowledgements

PDD Kit builds on the work of these projects:

- **Proof tools:** [Verus](https://github.com/verus-lang/verus), [LemmaScript](https://github.com/midspiral/lemmascript), [Lean 4](https://github.com/leanprover/lean4), [F\* and Pulse](https://github.com/FStarLang/FStar), [PAL](https://github.com/FStarLang/pal), [pal-csharp](https://github.com/FStarLang/pal-csharp), [KaRaMeL](https://github.com/FStarLang/karamel), the [Z3](https://github.com/Z3Prover/z3) solver, the [TLA+ tools](https://github.com/tlaplus/tlaplus) and [Apalache](https://github.com/apalache-mc/apalache).

For each project's license and the version or commit that PDD Kit uses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
