<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/hero-light.png" />
    <img src=".github/assets/hero-light.png" alt="PDD Kit: Proof infrastructure to ship code you can trust." width="100%" />
  </picture>
</p>

<p align="center">
  <em>PDD Kit is built with PDD Kit.</em>
</p>

<p align="center">
  <a href="#install">Install</a> · <a href="#example">Example</a> · <a href="#how-it-works">How it works</a> · <a href="#supported-languages">Supported languages</a> · <a href="#supported-agents">Supported agents</a>
</p>

**Proof-Driven Development Kit (PDD Kit)** gives your coding agent skills and tools for formal verification. You describe what your code should do. Your agent works with you to define the rules your code must follow, writes proofs, and runs a verifier to check them.

## Why formal verification?

Suppose your store offers free shipping on orders of $50 or more. Tests at $49.99 and $50.01 both pass, but your code still charges shipping at exactly $50.

Tests check examples. With [formal verification](https://en.wikipedia.org/wiki/Formal_verification), you can prove mathematically that the fee is correct for **every valid order total**, including the ones you didn't test.

## What does PDD Kit add to a verifier?

A verifier checks your code against a precise set of rules called a *specification* (or *spec*). It can't tell you whether those rules capture what you meant.

For example, you can prove that your shipping function calculates the right fee for any total it receives. **That proof can pass even if checkout sends the wrong total.**

PDD Kit helps your agent trace the call back to checkout and ask you about the missing rule:

> A $10 coupon brings a $50 order down to $40. Should shipping still be free?

You decide which total counts. Your agent adds that rule to the spec for checkout and runs the [verifier for your language](#supported-languages).

## Example

Here's how you and your agent could verify the shipping rule from checkout to the final fee.

### Decide what to prove

You tell your agent, “Shipping costs $5. Make it free at $50.” Your agent reads the code, tests, and history, then asks about the cutoff. You confirm that exactly $50 qualifies.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-plan-dark.webp" />
    <img src=".github/assets/feature-plan-light.webp" alt="Shipping costs $5. PDD Kit asks whether an order of exactly $50 should ship free. You approve free shipping for orders of $50 or more." width="600" />
  </picture>
</p>

### Prove the code

Your agent writes a spec for the shipping function and checks examples against it. After you approve the plan, your agent runs the verifier. The proof fails because the function uses `>` instead of `>=`. Your agent fixes the comparison and reruns the check.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-prove-dark.webp" />
    <img src=".github/assets/feature-prove-light.webp" alt="Tests pass at $49.99 and $50.01, but the proof finds a $5 fee at exactly $50. Changing the comparison from greater than to greater than or equal to fixes the rule." width="600" />
  </picture>
</p>

### Specification testing

Two independent agents look for cases where the proof passes but the store still charges the wrong fee. They find that checkout ignores a $10 coupon and sends the original $50 instead of the discounted $40.

You confirm that the cutoff applies **after discounts**. Your agent revises the plan for your approval, fixes checkout, and proves that the $40 order costs $5 to ship.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-fail-dark.webp" />
    <img src=".github/assets/feature-fail-light.webp" alt="The fee calculation is correct, but checkout passes $50 even after a $10 coupon reduces the order to $40. You confirm the cutoff applies after discounts. The agent passes the discounted total and proves the $40 order costs $5 to ship." width="600" />
  </picture>
</p>

### Ship it

Your agent adds the proof check to your build and continuous integration (CI). If a later change skips the discount, the checkout proof fails in CI even if the shipping function's tests pass.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-ci-dark.webp" />
    <img src=".github/assets/feature-ci-light.webp" alt="A later pull request removes the discount from the shipping fee calculation. Two unit tests still pass because they call the fee function directly. The checkout proof fails on the $10 coupon, blocking the merge." width="600" />
  </picture>
</p>

### Read the report

Your agent tells you what the proof covers, what tests checked, and what remains an assumption:

| Label | What it means | Shipping example |
| --- | --- | --- |
| **Proven** | The proof passed for every input the spec covers, under its stated assumptions. | Checkout applies the $50 cutoff after discounts. |
| **Tested** | The tests passed for specific examples. | A browser test checks the displayed fee. |
| **Trusted** | The proof relies on an assumption it doesn't check. | The coupon service returns a valid discount. |
| **Not applicable** | The property is outside this spec. | How fast the page loads. |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/feature-report-dark.webp" />
    <img src=".github/assets/feature-report-light.webp" alt="src/shipping.rs: The proof covers the $50 cutoff after discounts. A browser test checks the displayed fee. The coupon service is trusted to return a valid discount. Page load time is outside the spec." width="600" />
  </picture>
</p>

## Project status

PDD Kit is a research prototype from [Microsoft Research](https://www.microsoft.com/en-us/research/) and [GitHub Next](https://githubnext.com). It can change significantly between [releases](https://github.com/githubnext/pdd-kit/releases). See [GitHub issues](https://github.com/githubnext/pdd-kit/issues) for planned work and known problems.

A proof covers only the rules in the spec. Review the rules and assumptions before you rely on the result. Not every language or feature supports a proof on the code itself. See [Supported languages](#supported-languages).

## Getting started

Install PDD Kit once, then ask your coding agent to verify your code.

### Requirements

- macOS, Linux, or Windows on an x64 or arm64 processor.
- [Node.js](https://nodejs.org) 24.20 or later with `npm` on your `PATH`.
- At least one [supported coding agent](#supported-agents).

For the full list, see [Install PDD Kit](docs/getting-started/installation.md#before-you-begin).

### Install

The installer downloads PDD Kit from [GitHub Releases](https://github.com/githubnext/pdd-kit/releases) for your user account only. You don't need administrator rights. To choose specific agents or preview the changes, see [installer options](docs/getting-started/installation.md#choose-options).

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
| `--version TAG` | `-Version TAG` | Installs the exact release tag, such as `0.0.1` (no `v`), instead of the latest stable release. |
| `--prerelease` | `-Prerelease` | Installs the newest release, even if it's a prerelease. |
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

- **Update:** run `pdd-kit update`. If your version doesn't have that command, rerun the [installer](#install) without a version. See [update notices and source checkouts](docs/getting-started/installation.md#update).
- **Uninstall:** run `pdd-kit uninstall`. It lists what it removes and keeps, asks you to type `yes`, and keeps your plans.
- **Full guide:** see [Install PDD Kit](docs/getting-started/installation.md), [Verify your install](docs/reference/verifying-your-install.md) and [Troubleshooting](docs/getting-started/troubleshooting.md).

</details>

### Run your first verification task

Open your project in your coding agent and describe what you want to verify. For example:

| Task | What to ask |
| --- | --- |
| Existing project | Verify my codebase. |
| New project | Build a verified checkout service. Charge $5 for shipping if the total after discounts is under $50. Otherwise, shipping is free. |
| Migration | Migrate checkout into this service. Preserve the shipping rules and show me which behaviors you can prove equivalent. |

Your agent follows the target project's language and conventions. For a new project or migration without a target language, it defaults to **Lean**.

#### Review the plan

For one small, pure function, your agent can work directly in the conversation. For larger tasks, it writes a plan and a research page for each operation. Start with these files in your project. The links open examples from PDD Kit itself:

- [`plans/__plan__.md`](plans/__plan__.md) links to each operation's guarantees, decisions, and assumptions.
- [`research/__research__.md`](research/__research__.md) links to the evidence and proof strategy for each operation.

During planning, your agent adds missing function signatures and contracts where the code will ship. It keeps existing function bodies. To get a plan without source changes, ask for **plan only**.

#### Start the proof

If progress pauses, check for an unanswered question. Confirming the behavior doesn't start the proof. When the plan says `Status: ready to prove` and the rules match what you want, tell your agent:

```text
Prove the plan.
```

Your agent finishes the code in those same files, runs the verifier and tests, and reports what passed or what stopped it. If the spec needs to change, your agent brings the revised plan back to you.

See [Demos](docs/getting-started/demos.md) for a walkthrough, [example prompts for new projects and migrations](docs/getting-started/demos.md#new-projects-and-migrations), and commands.

## Supported languages

PDD Kit helps you prove code in place, in the same modules you build and ship:

| Language | Proof tool |
| --- | --- |
| **Lean** | Lean |
| **Rust** | Verus |
| **TypeScript** | LemmaScript |
| **C** | Pulse |
| **C#** | Pulse |

For protocols and state machines, your agent can check a TLA+ model and compare it with the implementation through tests. A proof about the model alone doesn't prove the code. See [which tools can check your code](packages/core/docs/proof-backends.md).

## Supported agents

The installer supports these integrations. Choose your agent for setup instructions and examples:

| Integration | Agents |
| --- | --- |
| Extension or package | [Atomic](apps/atomic-extension/README.md), [Pi](apps/pi-extension/README.md), [Gemini CLI](apps/gemini/README.md) |
| Plugin | [Claude Code](apps/claude-code-plugin/README.md), [Codex](apps/codex/README.md), [Copilot CLI](apps/copilot/README.md), [Droid](apps/droid-plugin/README.md), [OpenCode](apps/opencode-plugin/README.md), [Amp](apps/amp-plugin/README.md) |
| Power | [Kiro CLI](apps/kiro-cli/README.md) on macOS and Linux |

See [what setup does for each agent](docs/getting-started/installation.md#what-setup-does-for-each-agent) and [how to check your integration](docs/reference/verifying-your-install.md#check-your-agents-integration).

## How it works

Your agent uses PDD Kit's skills to decide what needs a plan. You approve the rules. The verifier checks the code against them.

```mermaid
flowchart LR
    ask["You describe<br/>the behavior"] --> scope{"One small,<br/>pure function?"}
    scope -- "Yes" --> inline["Check it directly"]
    scope -- "No" --> plan["Your agent writes<br/>and tests the spec"]
    plan -- "You approve" --> prove["Run the verifier<br/>and review the proof"]
    prove -- "Spec needs revision" --> plan
    prove -- "Checks pass" --> ship["Add checks to<br/>the build and CI"]
    inline --> report["Report results<br/>and assumptions"]
    ship --> report
```

<details>
<summary>Planning, step by step</summary>

The `pdd-plan` skill guides your agent through planning. Two reviewers check the spec and its examples before you approve the plan:

```mermaid
flowchart LR
    intent["Settle intent<br/>read code, ask what's open"] --> spec["Choose backends,<br/>write and check<br/>the spec and examples"]
    spec --> revA["Reviewer A"]
    spec --> revB["Reviewer B"]
    revA --> gate{"Both approve<br/>in one round?"}
    revB --> gate
    gate -- "findings" --> spec
    gate -- "yes" --> write["Write the plan and research<br/>plans/ and research/"]
```

</details>

<details>
<summary>Proving, step by step</summary>

The `pdd-prove` skill guides your agent through proof and repair. Two other agents try to find counterexamples. If the spec is wrong, you review the change before the proof continues:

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

For native Lean, your agent runs Lean through Lake. For other languages, PDD Kit's registered backends run their pinned tools on your code to decide whether they can prove it.

```mermaid
flowchart TB
    unit["A unit of your code"] --> named{"Does the plan, or a project<br/>setting for its path, name a backend?"}
    named -- "yes" --> explicit["Use that backend,<br/>or stop and say why"]
    named -- "no" --> protocol{"A protocol between<br/>several actors?"}
    protocol -- "yes" --> tla["A TLA+ model"]
    protocol -- "no" --> native{"Written in Lean?"}
    native -- "yes" --> lean["Prove it directly<br/>with Lean"]
    native -- "no" --> inplace{"Does the language's backend<br/>accept the code in place?"}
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

# Other Details

## Contributing

To make a development checkout, run the checks and open a pull request, see [CONTRIBUTING.md](CONTRIBUTING.md). Everyone who takes part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

PDD Kit is released under the MIT License: see [LICENSE.md](LICENSE.md). Third-party code and skills keep their own licenses, which [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists.

## Maintainers

PDD Kit is maintained by [Microsoft Research](https://www.microsoft.com/en-us/research/) and [GitHub Next](https://githubnext.com). See [CODEOWNERS](.github/CODEOWNERS) for the list of maintainers.

## Support

For common installer and setup errors, see [Troubleshooting](docs/getting-started/troubleshooting.md). To report a bug, ask a question or suggest a feature, see [SUPPORT.md](SUPPORT.md).

The maintainers try to answer issues, but there is no fixed response time. GitHub Support and GitHub Enterprise Support plans don't cover this project.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Do not report it in an issue or a pull request.

## Acknowledgements

PDD Kit builds on the work of these projects:

- **Proof tools:** [Verus](https://github.com/verus-lang/verus), [LemmaScript](https://github.com/midspiral/lemmascript), [Lean 4](https://github.com/leanprover/lean4), [F\* and Pulse](https://github.com/FStarLang/FStar), [PAL](https://github.com/FStarLang/pal), [pal-csharp](https://github.com/FStarLang/pal-csharp), [KaRaMeL](https://github.com/FStarLang/karamel), the [Z3](https://github.com/Z3Prover/z3) solver, the [TLA+ tools](https://github.com/tlaplus/tlaplus) and [Apalache](https://github.com/apalache-mc/apalache).

For each project's license and the version or commit that PDD Kit uses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
